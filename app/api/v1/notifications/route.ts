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
    const snap = await db
      .collection(COLLECTIONS.NOTIFICATION_LOGS)
      .where("userId", "==", ctx.uid)
      .limit(300)
      .get();

    let docs = snap.docs
      .map((d) => ({ ...(d.data() as NotificationLog), id: d.id }))
      .sort((a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime());

    if (status && status !== "all") {
      docs = docs.filter((l) => l.status === status);
    }
    if (cursor) {
      const idx = docs.findIndex((l) => l.id === cursor);
      if (idx >= 0) docs = docs.slice(idx + 1);
    }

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
