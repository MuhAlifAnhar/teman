import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import {
  assertOwnership,
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { AppError } from "@/lib/env";
import { formatOffsetLabel } from "@/lib/datetime";
import { getAdminDb } from "@/lib/firebase/admin";
import { buildReminderIdempotencyKey } from "@/lib/reminders/engine";
import { incrementUsageQuietly } from "@/lib/usage";
import { createReminderSchema } from "@/lib/validation";
import type { Activity, Reminder } from "@/lib/types";

export async function GET(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const activityId = searchParams.get("activityId");
    const limitParam = Math.min(200, Math.max(1, Number(searchParams.get("limit") ?? 100)));

    const db = getAdminDb();
    const snap = await db
      .collection(COLLECTIONS.REMINDERS)
      .where("userId", "==", ctx.uid)
      .limit(300)
      .get();

    let items = snap.docs
      .map((d) => ({ ...(d.data() as Reminder), id: d.id }))
      .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());

    if (activityId) {
      items = items.filter((r) => r.activityId === activityId);
    } else if (status && status !== "all") {
      items = items.filter((r) => r.status === status);
    }
    items = items.slice(0, limitParam);

    return NextResponse.json({ items });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireAuth(req);
    await ensureUserDocuments(ctx);
    const body = await req.json();
    const input = createReminderSchema.parse(body);

    const { data } = await assertOwnership(
      COLLECTIONS.ACTIVITIES,
      input.activityId,
      ctx.uid,
      "Aktivitas"
    );
    const activity = data as Activity;

    let scheduledDate: Date;
    let label = input.label ?? "Pengingat kustom";
    if (input.scheduledAt) {
      scheduledDate = new Date(input.scheduledAt);
    } else if (input.offsetMinutes) {
      scheduledDate = new Date(
        new Date(activity.startAt).getTime() - input.offsetMinutes * 60 * 1000
      );
      label = input.label ?? formatOffsetLabel(input.offsetMinutes);
    } else {
      throw new AppError(
        "Harap tentukan scheduledAt atau offsetMinutes untuk pengingat.",
        400,
        "VALIDATION_ERROR"
      );
    }

    if (Number.isNaN(scheduledDate.getTime())) {
      throw new AppError("Waktu pengingat tidak valid.", 400, "INVALID_DATE");
    }

    const scheduledAtIso = scheduledDate.toISOString();
    const idempotencyKey = buildReminderIdempotencyKey({
      userId: ctx.uid,
      activityId: input.activityId,
      channel: input.channel,
      targetType: input.targetType,
      scheduledAtIso,
    });
    const docId = idempotencyKey.slice(0, 32);

    const db = getAdminDb();
    const ref = db.collection(COLLECTIONS.REMINDERS).doc(docId);
    const existingSnap = await ref.get();
    if (existingSnap.exists) {
      const existing = existingSnap.data() as Reminder;
      if (existing.status !== "cancelled") {
        return NextResponse.json(
          {
            reminder: { ...existing, id: docId },
            deduplicated: true,
          },
          { status: 200 }
        );
      }
    }

    const now = new Date().toISOString();
    const reminder: Reminder = {
      id: docId,
      userId: ctx.uid,
      activityId: input.activityId,
      checklistId: input.checklistId ?? null,
      label,
      offsetMinutes: input.offsetMinutes ?? null,
      scheduledAt: scheduledAtIso,
      originalScheduledAt: scheduledAtIso,
      channel: input.channel,
      targetType: input.targetType,
      status: "pending",
      retryCount: 0,
      maxRetries: 5,
      nextRetryAt: null,
      processingStartedAt: null,
      lockedBy: null,
      sentAt: null,
      errorMessage: null,
      idempotencyKey,
      createdAt: now,
      updatedAt: now,
    };

    await ref.set(reminder);
    await incrementUsageQuietly(ctx.uid, "remindersCount", 1);

    return NextResponse.json({ reminder, deduplicated: false }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
