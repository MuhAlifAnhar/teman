import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import { handleApiError, requireAuth } from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import type { NotificationLog } from "@/lib/types";

export async function GET(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const limitParam = Math.min(100, Math.max(1, Number(searchParams.get("limit") ?? 40)));
    const cursor = searchParams.get("cursor");

    const db = getAdminDb();
    let query: FirebaseFirestore.Query = db
      .collection(COLLECTIONS.NOTIFICATION_LOGS)
      .where("userId", "==", ctx.uid);

    if (status && status !== "all") {
      query = query.where("status", "==", status);
    }

    query = query.orderBy("sentAt", "desc");

    if (cursor) {
      const cSnap = await db.collection(COLLECTIONS.NOTIFICATION_LOGS).doc(cursor).get();
      if (cSnap.exists && (cSnap.data() as NotificationLog).userId === ctx.uid) {
        query = query.startAfter(cSnap);
      }
    }

    const snap = await query.limit(limitParam + 1).get();
    const docs = snap.docs.map((d) => ({ ...(d.data() as NotificationLog), id: d.id }));
    const hasMore = docs.length > limitParam;
    const items = docs.slice(0, limitParam);

    return NextResponse.json({
      items,
      hasMore,
      nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
