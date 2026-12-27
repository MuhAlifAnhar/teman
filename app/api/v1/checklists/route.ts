import { NextResponse } from "next/server";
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

    let query: FirebaseFirestore.Query = db
      .collection(COLLECTIONS.CHECKLISTS)
      .where("userId", "==", ctx.uid);

    if (status === "pending") {
      query = query.where("isCompleted", "==", false);
    } else if (status === "completed") {
      query = query.where("isCompleted", "==", true);
    }

    const [clSnap, actSnap] = await Promise.all([
      query.limit(250).get(),
      db
        .collection(COLLECTIONS.ACTIVITIES)
        .where("userId", "==", ctx.uid)
        .limit(250)
        .get(),
    ]);

    const activityMap = new Map<string, Activity>();
    for (const d of actSnap.docs) {
      activityMap.set(d.id, { ...(d.data() as Activity), id: d.id });
    }

    const items = clSnap.docs
      .map((d) => {
        const item = { ...(d.data() as ChecklistItem), id: d.id };
        const act = activityMap.get(item.activityId);
        return {
          ...item,
          activityTitle: act?.title ?? "Aktivitas",
          activityCategory: act?.category ?? "other",
          activityStartAt: act?.startAt ?? null,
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
