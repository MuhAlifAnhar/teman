import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import {
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { exportActivityToGoogleCalendar } from "@/lib/integrations/google-calendar";
import { recomputeRemindersForActivity } from "@/lib/reminders/engine";
import { checkAndIncrementUsage } from "@/lib/usage";
import { createActivitySchema } from "@/lib/validation";
import type { Activity, ChecklistItem } from "@/lib/types";

export async function GET(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category");
    const status = searchParams.get("status");
    const priority = searchParams.get("priority");
    const projectId = searchParams.get("projectId");
    const q = (searchParams.get("q") ?? "").trim().toLowerCase();
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const cursor = searchParams.get("cursor");
    const limitParam = Math.min(200, Math.max(1, Number(searchParams.get("limit") ?? 50)));

    const db = getAdminDb();
    let query: FirebaseFirestore.Query = db
      .collection(COLLECTIONS.ACTIVITIES)
      .where("userId", "==", ctx.uid);

    if (category && category !== "all") {
      query = query.where("category", "==", category);
    } else if (status && status !== "all") {
      query = query.where("status", "==", status);
    } else if (projectId && projectId !== "all") {
      query = query.where("projectId", "==", projectId);
    }

    if (from) query = query.where("startAt", ">=", from);
    if (to) query = query.where("startAt", "<=", to);

    query = query.orderBy("startAt", "asc");

    if (cursor) {
      const cursorSnap = await db.collection(COLLECTIONS.ACTIVITIES).doc(cursor).get();
      if (cursorSnap.exists && (cursorSnap.data() as Activity).userId === ctx.uid) {
        query = query.startAfter(cursorSnap);
      }
    }

    const fetchLimit = q || (status && status !== "all") || (priority && priority !== "all")
      ? Math.min(250, limitParam * 3)
      : limitParam + 1;

    const snap = await query.limit(fetchLimit).get();
    let items = snap.docs.map((d) => ({ ...(d.data() as Activity), id: d.id }));

    if (status && status !== "all") {
      items = items.filter((a) => a.status === status);
    }
    if (priority && priority !== "all") {
      items = items.filter((a) => a.priority === priority);
    }
    if (category && category !== "all") {
      items = items.filter((a) => a.category === category);
    }
    if (projectId && projectId !== "all") {
      items = items.filter((a) => a.projectId === projectId);
    }
    if (q) {
      items = items.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.description.toLowerCase().includes(q) ||
          (a.location ?? "").toLowerCase().includes(q) ||
          (a.preparationNotes ?? "").toLowerCase().includes(q)
      );
    }

    const hasMore = items.length > limitParam;
    const pageItems = items.slice(0, limitParam);
    const nextCursor = hasMore ? pageItems[pageItems.length - 1]?.id ?? null : null;

    return NextResponse.json({
      items: pageItems,
      nextCursor,
      hasMore,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const { profile, preferences } = await ensureUserDocuments(ctx);
    const body = await req.json();
    const input = createActivitySchema.parse(body);

    await checkAndIncrementUsage(ctx.uid, profile.plan, "activitiesCount", 1);

    const db = getAdminDb();
    const ref = db.collection(COLLECTIONS.ACTIVITIES).doc();
    const now = new Date().toISOString();
    const endAt =
      input.endAt ??
      new Date(
        new Date(input.startAt).getTime() + (input.allDay ? 24 : 1) * 60 * 60 * 1000
      ).toISOString();

    const initialChecklist = input.initialChecklist ?? [];

    let activity: Activity = {
      id: ref.id,
      userId: ctx.uid,
      title: input.title,
      category: input.category,
      description: input.description,
      startAt: new Date(input.startAt).toISOString(),
      endAt: new Date(endAt).toISOString(),
      allDay: input.allDay,
      timezone: input.timezone || preferences.timezone,
      location: input.location ?? null,
      meetingUrl: input.meetingUrl ?? null,
      priority: input.priority,
      status: input.status,
      recurrence: input.recurrence,
      preparationNotes: input.preparationNotes,
      projectId: input.projectId ?? null,
      sessions: input.sessions,
      attachments: input.attachments,
      googleCalendarId: null,
      googleEventId: null,
      syncStatus: "not_synced",
      lastSyncedAt: null,
      lastModifiedSource: "teman",
      checklistTotal: initialChecklist.length,
      checklistCompleted: 0,
      createdAt: now,
      updatedAt: now,
    };

    await ref.set(activity);

    // Simpan checklist awal bila ada
    if (initialChecklist.length > 0) {
      const batch = db.batch();
      for (const item of initialChecklist) {
        const cRef = db.collection(COLLECTIONS.CHECKLISTS).doc();
        const checklist: ChecklistItem = {
          id: cRef.id,
          userId: ctx.uid,
          activityId: activity.id,
          title: item.title,
          description: item.description ?? "",
          isCompleted: false,
          deadline: null,
          remindAt: null,
          createdAt: now,
          updatedAt: now,
        };
        batch.set(cRef, checklist);
      }
      await batch.commit();
    }

    // Hitung reminder otomatis
    const reminderResult = await recomputeRemindersForActivity({
      activity,
      preferences,
      plan: profile.plan,
      customOffsetsMinutes: input.customReminderOffsetsMinutes,
    });

    // Opsional: export langsung ke Google Calendar (atau buat link Google Meet)
    let googleWarning: string | null = null;
    if (input.syncToGoogle || input.createGoogleMeet) {
      try {
        const gRes = await exportActivityToGoogleCalendar(ctx.uid, activity, {
          createMeet: Boolean(input.createGoogleMeet || preferences.autoCreateGoogleMeet),
          calendarId: preferences.googleCalendarId || undefined,
        });
        const syncNow = new Date().toISOString();
        const syncUpdate = {
          googleCalendarId: gRes.googleCalendarId,
          googleEventId: gRes.googleEventId,
          googleEtag: gRes.googleEtag,
          googleUpdatedAt: gRes.googleUpdatedAt,
          meetingUrl: gRes.meetingUrl ?? activity.meetingUrl,
          syncStatus: "synced" as const,
          lastSyncedAt: syncNow,
          updatedAt: syncNow,
        };
        await ref.update(syncUpdate);
        activity = { ...activity, ...syncUpdate };
      } catch (err) {
        googleWarning =
          err instanceof Error
            ? err.message
            : "Gagal sinkronisasi otomatis ke Google Calendar.";
        await ref.update({ syncStatus: "error" });
        activity = { ...activity, syncStatus: "error" };
      }
    }

    return NextResponse.json(
      {
        activity,
        remindersCreated: reminderResult.created,
        googleWarning,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
