import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import {
  assertOwnership,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { buildReminderIdempotencyKey } from "@/lib/reminders/engine";
import { updateReminderSchema } from "@/lib/validation";
import type { Reminder } from "@/lib/types";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuth(req);
    const { id } = await params;
    const { ref, data } = await assertOwnership(
      COLLECTIONS.REMINDERS,
      id,
      ctx.uid,
      "Pengingat"
    );
    const existing = data as Reminder;
    const body = await req.json();
    const input = updateReminderSchema.parse(body);

    const nextScheduledAt = input.scheduledAt
      ? new Date(input.scheduledAt).toISOString()
      : existing.scheduledAt;
    const nextChannel = input.channel ?? existing.channel;
    const nextTargetType = input.targetType ?? existing.targetType ?? "personal";

    const updates: Partial<Reminder> = {
      updatedAt: new Date().toISOString(),
    };
    if (input.label !== undefined) updates.label = input.label;
    if (input.channel !== undefined) updates.channel = nextChannel;
    if (input.targetType !== undefined) updates.targetType = nextTargetType;
    if (input.status !== undefined) {
      updates.status = input.status;
      if (input.status === "pending") {
        updates.nextRetryAt = null;
        updates.errorMessage = null;
        updates.retryCount = 0;
      }
    }
    if (input.scheduledAt !== undefined) {
      updates.scheduledAt = nextScheduledAt;
      updates.originalScheduledAt = nextScheduledAt;
      updates.idempotencyKey = buildReminderIdempotencyKey({
        userId: ctx.uid,
        activityId: existing.activityId,
        channel: nextChannel,
        targetType: nextTargetType,
        scheduledAtIso: nextScheduledAt,
      });
    }

    await ref.update(updates);
    return NextResponse.json({ reminder: { ...existing, ...updates, id } });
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
    const { ref } = await assertOwnership(
      COLLECTIONS.REMINDERS,
      id,
      ctx.uid,
      "Pengingat"
    );
    await ref.delete();
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    return handleApiError(err);
  }
}
