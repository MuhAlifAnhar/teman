import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import {
  assertOwnership,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { autoCompleteSingleActivityIfPast } from "@/lib/activities/auto-complete";
import { getAdminDb } from "@/lib/firebase/admin";
import { createChecklistSchema } from "@/lib/validation";
import type { ChecklistItem } from "@/lib/types";

async function syncActivityChecklistCounts(userId: string, activityId: string) {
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
    const activity = { ...(data as import("@/lib/types").Activity), id };

    const db = getAdminDb();
    const snap = await db
      .collection(COLLECTIONS.CHECKLISTS)
      .where("userId", "==", ctx.uid)
      .where("activityId", "==", id)
      .get();

    const rawItems = snap.docs
      .map((d) => ({ ...(d.data() as ChecklistItem), id: d.id }))
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    const resolved = await autoCompleteSingleActivityIfPast(activity, rawItems);
    const items = resolved.checklists ?? rawItems;
    const completed = items.filter((i) => i.isCompleted).length;

    return NextResponse.json({
      items,
      total: items.length,
      completed,
      percent: items.length > 0 ? Math.round((completed / items.length) * 100) : 0,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuth(req);
    const { id } = await params;
    await assertOwnership(COLLECTIONS.ACTIVITIES, id, ctx.uid, "Aktivitas");

    const body = await req.json();
    const input = createChecklistSchema.parse(body);
    const db = getAdminDb();
    const ref = db.collection(COLLECTIONS.CHECKLISTS).doc();
    const now = new Date().toISOString();

    const item: ChecklistItem = {
      id: ref.id,
      userId: ctx.uid,
      activityId: id,
      title: input.title,
      description: input.description,
      isCompleted: input.isCompleted,
      deadline: input.deadline ? new Date(input.deadline).toISOString() : null,
      remindAt: input.remindAt ? new Date(input.remindAt).toISOString() : null,
      createdAt: now,
      updatedAt: now,
    };
    await ref.set(item);
    const counts = await syncActivityChecklistCounts(ctx.uid, id);

    return NextResponse.json({ item, counts }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
