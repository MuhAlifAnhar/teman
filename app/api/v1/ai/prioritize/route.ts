import { NextResponse } from "next/server";
import { getAiProvider } from "@/lib/ai";
import { COLLECTIONS } from "@/lib/constants";
import {
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { formatIndonesianDateTime } from "@/lib/datetime";
import { getAdminDb } from "@/lib/firebase/admin";
import { checkAndIncrementUsage, enforceRateLimit } from "@/lib/usage";
import { aiPrioritizeSchema } from "@/lib/validation";
import type { Activity } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const ctx = await requireAuth(req);
    await enforceRateLimit(ctx.uid, "ai_req", 10, 60);
    const { profile, preferences } = await ensureUserDocuments(ctx);
    const body = await req.json().catch(() => ({}));
    const input = aiPrioritizeSchema.parse(body);

    await checkAndIncrementUsage(ctx.uid, profile.plan, "aiRequestsCount", 1);

    const tz = preferences.timezone || profile.timezone || "Asia/Makassar";
    const db = getAdminDb();

    const snap = await db
      .collection(COLLECTIONS.ACTIVITIES)
      .where("userId", "==", ctx.uid)
      .limit(150)
      .get();

    const activeActivities = snap.docs
      .map((d) => ({ ...(d.data() as Activity), id: d.id }))
      .filter((a) => a.status !== "completed" && a.status !== "cancelled")
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
      .slice(0, 25)
      .map((a) => {
        const startMs = new Date(a.startAt).getTime();
        const endMs = new Date(a.endAt || a.startAt).getTime();
        const durationMinutes = Math.max(
          15,
          Math.round((endMs - startMs) / 60000) || 60
        );
        const total = a.checklistTotal ?? 0;
        const done = a.checklistCompleted ?? 0;
        return {
          id: a.id,
          title: a.title,
          category: a.category,
          startAtLocal: formatIndonesianDateTime(a.startAt, tz),
          endAtLocal: formatIndonesianDateTime(a.endAt, tz),
          durationMinutes,
          priority: a.priority,
          status: a.status,
          incompleteChecklistCount: Math.max(0, total - done),
          checklistTotal: total,
          preparationNotes: (a.preparationNotes || "").slice(0, 240),
        };
      });

    if (activeActivities.length === 0) {
      return NextResponse.json({
        result: {
          summary:
            "Saat ini tidak ada aktivitas aktif yang perlu diprioritaskan. Tambahkan aktivitas terlebih dahulu untuk mendapatkan rekomendasi.",
          recommendations: [],
          scheduleConflicts: [],
          generatedAt: new Date().toISOString(),
        },
        provider: getAiProvider().name,
      });
    }

    const result = await getAiProvider().prioritizeActivities({
      timezone: tz,
      nowLocal: formatIndonesianDateTime(new Date(), tz),
      availableHoursToday: input.availableHoursToday,
      focusNote: input.focusNote,
      activities: activeActivities,
    });

    return NextResponse.json({
      result,
      provider: getAiProvider().name,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
