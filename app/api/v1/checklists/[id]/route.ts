import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import {
  assertOwnership,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { updateChecklistSchema } from "@/lib/validation";
import type { ChecklistItem } from "@/lib/types";

async function syncCounts(userId: string, activityId: string) {
  const db = getAdminDb();
  const snap = await db
    .collection(COLLECTIONS.CHECKLISTS)
    .where("userId", "==", userId)
    .where("activityId", "==", activityId)
    .get();
  const total = snap.size;
  const completed = snap.docs.filter((d) => Boolean((d.data() as ChecklistItem).isCompleted)).length;
  await db
    .collection(COLLECTIONS.ACTIVITIES)
    .doc(activityId)
    .set(
      {
        checklistTotal: total,
        checklistCompleted: completed,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  return { total, completed };
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuth(req);
    const { id } = await params;
    const { ref, data } = await assertOwnership(
      COLLECTIONS.CHECKLISTS,
      id,
      ctx.uid,
      "Checklist"
    );
    const existing = data as ChecklistItem;
    const body = await req.json();
    const input = updateChecklistSchema.parse(body);

    const updates: Partial<ChecklistItem> = {
      updatedAt: new Date().toISOString(),
    };
    if (input.title !== undefined) updates.title = input.title;
    if (input.description !== undefined) updates.description = input.description;
    if (input.isCompleted !== undefined) {
      updates.isCompleted = input.isCompleted;
      updates.autoCompleted = false;
    }
    if (input.deadline !== undefined)
      updates.deadline = input.deadline ? new Date(input.deadline).toISOString() : null;
    if (input.remindAt !== undefined)
      updates.remindAt = input.remindAt ? new Date(input.remindAt).toISOString() : null;

    await ref.update(updates);
    const counts = await syncCounts(ctx.uid, existing.activityId);

    return NextResponse.json({
      item: { ...existing, ...updates, id },
      counts,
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
      COLLECTIONS.CHECKLISTS,
      id,
      ctx.uid,
      "Checklist"
    );
    const existing = data as ChecklistItem;
    await ref.delete();
    const counts = await syncCounts(ctx.uid, existing.activityId);

    return NextResponse.json({ deleted: true, id, counts });
  } catch (err) {
    return handleApiError(err);
  }
}
