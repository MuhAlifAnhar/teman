import { NextResponse } from "next/server";
import { getAiProvider } from "@/lib/ai";
import { COLLECTIONS } from "@/lib/constants";
import {
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import {
  formatIndonesianDate,
  formatIndonesianDateTime,
  getStartAndEndOfLocalDayUtc,
} from "@/lib/datetime";
import { getAdminDb } from "@/lib/firebase/admin";
import { checkAndIncrementUsage, enforceRateLimit } from "@/lib/usage";
import { aiDailyBriefingSchema } from "@/lib/validation";
import type { Activity, ChecklistItem } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const ctx = await requireAuth(req);
    await enforceRateLimit(ctx.uid, "ai_req", 10, 60);
    const { profile, preferences } = await ensureUserDocuments(ctx);
    const body = await req.json().catch(() => ({}));
    const input = aiDailyBriefingSchema.parse(body);

    await checkAndIncrementUsage(ctx.uid, profile.plan, "aiRequestsCount", 1);

    const tz = preferences.timezone || profile.timezone || "Asia/Makassar";
    const now = new Date();
    const baseDate =
      input.scope === "tomorrow"
        ? new Date(now.getTime() + 24 * 60 * 60 * 1000)
        : now;
    const { start: dayStart, end: dayEnd } = getStartAndEndOfLocalDayUtc(baseDate, tz);
    const rangeEnd =
      input.scope === "week"
        ? new Date(dayStart.getTime() + 7 * 24 * 60 * 60 * 1000)
        : dayEnd;

    const db = getAdminDb();
    const [actSnap, clSnap] = await Promise.all([
      db
        .collection(COLLECTIONS.ACTIVITIES)
        .where("userId", "==", ctx.uid)
        .limit(200)
        .get(),
      db
        .collection(COLLECTIONS.CHECKLISTS)
        .where("userId", "==", ctx.uid)
        .limit(200)
        .get(),
    ]);

    const checklistByAct = new Map<string, ChecklistItem[]>();
    for (const d of clSnap.docs) {
      const c = { ...(d.data() as ChecklistItem), id: d.id };
      const arr = checklistByAct.get(c.activityId) ?? [];
      arr.push(c);
      checklistByAct.set(c.activityId, arr);
    }

    const dayStartMs = dayStart.getTime();
    const rangeEndMs = rangeEnd.getTime();
    const activities = actSnap.docs
      .map((d) => ({ ...(d.data() as Activity), id: d.id }))
      .filter((a) => {
        if (a.status === "cancelled") return false;
        const ms = new Date(a.startAt).getTime();
        return ms >= dayStartMs && ms <= rangeEndMs;
      })
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
      .slice(0, 40)
      .map((a) => {
        const cls = checklistByAct.get(a.id) ?? [];
        const incomplete = cls.filter((c) => !c.isCompleted);
        return {
          id: a.id,
          title: a.title,
          category: a.category,
          startAtLocal: formatIndonesianDateTime(a.startAt, tz),
          endAtLocal: formatIndonesianDateTime(a.endAt, tz),
          location: a.location,
          priority: a.priority,
          status: a.status,
          checklistTotal: cls.length,
          checklistCompleted: cls.length - incomplete.length,
          incompleteChecklistTitles: incomplete.map((c) => c.title).slice(0, 8),
        };
      });

    const dateLabel =
      input.scope === "week"
        ? `7 hari ke depan (${formatIndonesianDate(dayStart, tz, { shortMonth: true })} – ${formatIndonesianDate(rangeEnd, tz, { shortMonth: true })})`
        : formatIndonesianDate(dayStart, tz, { includeWeekday: true });

    const briefing = await getAiProvider().generateDailyBriefing({
      timezone: tz,
      scope: input.scope,
      dateLabel,
      activities,
    });

    return NextResponse.json({
      briefing,
      activitiesCount: activities.length,
      provider: getAiProvider().name,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
