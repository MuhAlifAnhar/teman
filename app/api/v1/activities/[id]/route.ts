import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import {
  assertOwnership,
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { autoCompleteSingleActivityIfPast } from "@/lib/activities/auto-complete";
import {
  deleteActivityFromGoogleCalendar,
  exportActivityToGoogleCalendar,
} from "@/lib/integrations/google-calendar";
import {
  cancelRemindersForActivity,
  recomputeRemindersForActivity,
} from "@/lib/reminders/engine";
import { updateActivitySchema } from "@/lib/validation";
import type { Activity, ChecklistItem, Reminder } from "@/lib/types";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuth(req);
    const { id } = await params;
    const { data } = await assertOwnership(
      COLLECTIONS.ACTIVITIES,
      id,
      ctx.uid,
      "Aktivitas"
    );
    const activity = { ...(data as Activity), id };
    const db = getAdminDb();

    const [checklistsSnap, remindersSnap] = await Promise.all([
      db
        .collection(COLLECTIONS.CHECKLISTS)
        .where("userId", "==", ctx.uid)
        .where("activityId", "==", id)
        .get(),
      db
        .collection(COLLECTIONS.REMINDERS)
        .where("userId", "==", ctx.uid)
        .where("activityId", "==", id)
        .get(),
    ]);

    const rawChecklists = checklistsSnap.docs
      .map((d) => ({ ...(d.data() as ChecklistItem), id: d.id }))
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    const rawReminders = remindersSnap.docs
      .map((d) => ({ ...(d.data() as Reminder), id: d.id }))
      .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());

    const resolved = await autoCompleteSingleActivityIfPast(
      activity,
      rawChecklists,
      rawReminders
    );

    return NextResponse.json({
      activity: resolved.activity,
      checklists: resolved.checklists ?? rawChecklists,
      reminders: resolved.reminders ?? rawReminders,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuth(req);
    const { id } = await params;
    const { profile, preferences } = await ensureUserDocuments(ctx);
    const { ref, data } = await assertOwnership(
      COLLECTIONS.ACTIVITIES,
      id,
      ctx.uid,
      "Aktivitas"
    );
    const existing = { ...(data as Activity), id };

    const body = await req.json();
    const input = updateActivitySchema.parse(body);
    const now = new Date().toISOString();

    const updates: Partial<Activity> = {
      updatedAt: now,
      lastModifiedSource: "teman",
    };

    if (input.title !== undefined) updates.title = input.title;
    if (input.category !== undefined) updates.category = input.category;
    if (input.description !== undefined) updates.description = input.description;
    if (input.startAt !== undefined)
      updates.startAt = new Date(input.startAt).toISOString();
    if (input.endAt !== undefined)
      updates.endAt = new Date(input.endAt).toISOString();
    if (input.allDay !== undefined) updates.allDay = input.allDay;
    if (input.timezone !== undefined) updates.timezone = input.timezone;
    if (input.location !== undefined) updates.location = input.location;
    if (input.meetingUrl !== undefined) updates.meetingUrl = input.meetingUrl;
    if (input.priority !== undefined) updates.priority = input.priority;
    if (input.status !== undefined) {
      updates.status = input.status;
      updates.autoCompleted = false;
    }
    if (input.recurrence !== undefined) updates.recurrence = input.recurrence;
    if (input.preparationNotes !== undefined)
      updates.preparationNotes = input.preparationNotes;
    if (input.projectId !== undefined) updates.projectId = input.projectId;
    if (input.sessions !== undefined) updates.sessions = input.sessions;
    if (input.attachments !== undefined) updates.attachments = input.attachments;

    if (existing.googleEventId) {
      updates.syncStatus = "pending";
    }

    await ref.update(updates);
    let updated: Activity = { ...existing, ...updates };

    // Hitung ulang reminder jika jadwal, timezone, atau status berubah
    const scheduleChanged =
      (input.startAt !== undefined &&
        new Date(input.startAt).getTime() !== new Date(existing.startAt).getTime()) ||
      (input.timezone !== undefined && input.timezone !== existing.timezone) ||
      (input.status !== undefined && input.status !== existing.status) ||
      Boolean(input.recomputeReminders) ||
      Boolean(input.customReminderOffsetsMinutes);

    let remindersInfo = { created: 0, cancelled: 0 };
    if (scheduleChanged) {
      remindersInfo = await recomputeRemindersForActivity({
        activity: updated,
        preferences,
        plan: profile.plan,
        customOffsetsMinutes: input.customReminderOffsetsMinutes,
      });
    }

    // Opsional sync update ke Google Calendar
    let googleWarning: string | null = null;
    if (input.syncToGoogle || input.createGoogleMeet) {
      try {
        const gRes = await exportActivityToGoogleCalendar(ctx.uid, updated, {
          createMeet: Boolean(input.createGoogleMeet),
          calendarId: updated.googleCalendarId || preferences.googleCalendarId || undefined,
        });
        const syncNow = new Date().toISOString();
        const syncFields = {
          googleCalendarId: gRes.googleCalendarId,
          googleEventId: gRes.googleEventId,
          googleEtag: gRes.googleEtag,
          googleUpdatedAt: gRes.googleUpdatedAt,
          meetingUrl: gRes.meetingUrl ?? updated.meetingUrl,
          syncStatus: "synced" as const,
          lastSyncedAt: syncNow,
        };
        await ref.update(syncFields);
        updated = { ...updated, ...syncFields };
      } catch (err) {
        googleWarning =
          err instanceof Error
            ? err.message
            : "Gagal sinkronisasi perubahan ke Google Calendar.";
      }
    }

    return NextResponse.json({
      activity: updated,
      remindersInfo,
      googleWarning,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuth(req);
    const { id } = await params;
    const { ref, data } = await assertOwnership(
      COLLECTIONS.ACTIVITIES,
      id,
      ctx.uid,
      "Aktivitas"
    );
    const activity = data as Activity;
    const db = getAdminDb();

    // Nonaktifkan semua reminder terkait
    await cancelRemindersForActivity(ctx.uid, id);

    // Hapus checklist terkait
    const clSnap = await db
      .collection(COLLECTIONS.CHECKLISTS)
      .where("userId", "==", ctx.uid)
      .where("activityId", "==", id)
      .get();
    const batch = db.batch();
    for (const d of clSnap.docs) batch.delete(d.ref);
    batch.delete(ref);
    await batch.commit();

    // Hapus event remote di Google Calendar jika terhubung
    if (activity.googleEventId) {
      await deleteActivityFromGoogleCalendar(
        ctx.uid,
        activity.googleCalendarId,
        activity.googleEventId
      );
    }

    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    return handleApiError(err);
  }
}
