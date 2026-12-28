import { NextResponse } from "next/server";
import { autoCompletePastForUser } from "@/lib/activities/auto-complete";
import { COLLECTIONS } from "@/lib/constants";
import { handleApiError, requireAuth } from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import type { Activity, ChecklistItem } from "@/lib/types";

export async function GET(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status"); // all | pending | completed
    const db = getAdminDb();

    // Ambil semua checklist & aktivitas user agar auto-complete dijalankan sebelum filter status
    const [clSnap, actSnap] = await Promise.all([
      db
        .collection(COLLECTIONS.CHECKLISTS)
        .where("userId", "==", ctx.uid)
        .limit(500)
        .get(),
      db
        .collection(COLLECTIONS.ACTIVITIES)
        .where("userId", "==", ctx.uid)
        .limit(500)
        .get(),
    ]);

    const allChecklists = clSnap.docs.map(
      (d) => ({ ...(d.data() as ChecklistItem), id: d.id })
    );
    const allActivities = actSnap.docs.map(
      (d) => ({ ...(d.data() as Activity), id: d.id })
    );

    await autoCompletePastForUser(ctx.uid, {
      activities: allActivities,
      checklists: allChecklists,
    });

    const activityMap = new Map<string, Activity>();
    for (const act of allActivities) {
      activityMap.set(act.id, act);
    }

    let filtered = allChecklists;
    if (status === "pending") {
      filtered = allChecklists.filter((c) => !c.isCompleted);
    } else if (status === "completed") {
      filtered = allChecklists.filter((c) => c.isCompleted);
    }

    const items = filtered
      .map((item) => {
        const act = activityMap.get(item.activityId);
        return {
          ...item,
          activityTitle: act?.title ?? "Aktivitas",
          activityCategory: act?.category ?? "other",
          activityStartAt: act?.startAt ?? null,
          activityEndAt: act?.endAt ?? null,
          activityStatus: act?.status ?? "planned",
        };
      })
      .sort((a, b) => {
        if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
        const da = a.deadline || a.activityStartAt || a.createdAt;
        const dbVal = b.deadline || b.activityStartAt || b.createdAt;
        return new Date(da).getTime() - new Date(dbVal).getTime();
      });

    return NextResponse.json({ items });
  } catch (err) {
    return handleApiError(err);
  }
}
