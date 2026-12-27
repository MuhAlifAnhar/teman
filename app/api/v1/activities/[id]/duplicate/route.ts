import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import {
  assertOwnership,
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { recomputeRemindersForActivity } from "@/lib/reminders/engine";
import { checkAndIncrementUsage } from "@/lib/usage";
import type { Activity, ChecklistItem } from "@/lib/types";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuth(req);
    const { id } = await params;
    const { profile, preferences } = await ensureUserDocuments(ctx);
    const { data } = await assertOwnership(
      COLLECTIONS.ACTIVITIES,
      id,
      ctx.uid,
      "Aktivitas"
    );
    await checkAndIncrementUsage(ctx.uid, profile.plan, "activitiesCount", 1);

    const orig = data as Activity;
    const db = getAdminDb();
    const now = new Date().toISOString();
    const newRef = db.collection(COLLECTIONS.ACTIVITIES).doc();

    const clSnap = await db
      .collection(COLLECTIONS.CHECKLISTS)
      .where("userId", "==", ctx.uid)
      .where("activityId", "==", id)
      .get();

    const copy: Activity = {
      ...orig,
      id: newRef.id,
      userId: ctx.uid,
      title: `${orig.title} (Salinan)`,
      status: "planned",
      googleCalendarId: null,
      googleEventId: null,
      googleEtag: null,
      googleUpdatedAt: null,
      syncStatus: "not_synced",
      lastSyncedAt: null,
      lastModifiedSource: "teman",
      checklistTotal: clSnap.size,
      checklistCompleted: 0,
      createdAt: now,
      updatedAt: now,
    };

    const batch = db.batch();
    batch.set(newRef, copy);
    for (const d of clSnap.docs) {
      const c = d.data() as ChecklistItem;
      const cRef = db.collection(COLLECTIONS.CHECKLISTS).doc();
      batch.set(cRef, {
        ...c,
        id: cRef.id,
        activityId: newRef.id,
        isCompleted: false,
        createdAt: now,
        updatedAt: now,
      });
    }
    await batch.commit();

    await recomputeRemindersForActivity({
      activity: copy,
      preferences,
      plan: profile.plan,
    });

    return NextResponse.json({ activity: copy }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
