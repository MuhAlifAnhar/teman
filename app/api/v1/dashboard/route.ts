import { NextResponse } from "next/server";
import { COLLECTIONS, PLAN_QUOTAS } from "@/lib/constants";
import {
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import {
  formatLocalDateKey,
  getStartAndEndOfLocalDayUtc,
} from "@/lib/datetime";
import { getAdminDb } from "@/lib/firebase/admin";
import { autoCompletePastForUser } from "@/lib/activities/auto-complete";
import { getUserMonthlyUsage } from "@/lib/usage";
import type { Activity, ChecklistItem, Project } from "@/lib/types";

export async function GET(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const { profile, preferences } = await ensureUserDocuments(ctx);
    const db = getAdminDb();
    const tz = preferences.timezone || profile.timezone || "Asia/Makassar";
    const now = new Date();
    const nowMs = now.getTime();
    const { start: todayStart, end: todayEnd } = getStartAndEndOfLocalDayUtc(now, tz);

    const [activitiesSnap, projectsSnap, pendingChecklistsSnap, usage] =
      await Promise.all([
        db
          .collection(COLLECTIONS.ACTIVITIES)
          .where("userId", "==", ctx.uid)
          .limit(300)
          .get(),
        db
          .collection(COLLECTIONS.PROJECTS)
          .where("userId", "==", ctx.uid)
          .limit(50)
          .get(),
        db
          .collection(COLLECTIONS.CHECKLISTS)
          .where("userId", "==", ctx.uid)
          .where("isCompleted", "==", false)
          .limit(100)
          .get(),
        getUserMonthlyUsage(ctx.uid),
      ]);

    const activities = activitiesSnap.docs
      .map((d) => ({ ...(d.data() as Activity), id: d.id }))
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
    const projects = projectsSnap.docs
      .map((d) => ({ ...(d.data() as Project), id: d.id }))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const rawIncompleteChecklists = pendingChecklistsSnap.docs.map(
      (d) => ({ ...(d.data() as ChecklistItem), id: d.id })
    );

    const autoRes = await autoCompletePastForUser(ctx.uid, {
      activities,
      nowMs,
    });
    const incompleteChecklists = rawIncompleteChecklists.filter(
      (c) => !autoRes.completedChecklistIds.has(c.id)
    );

    const todayKey = formatLocalDateKey(now, tz);
    const weekEndMs = todayStart.getTime() + 7 * 24 * 60 * 60 * 1000;

    const todayActivities = activities.filter((a) => {
      const startMs = new Date(a.startAt).getTime();
      return (
        a.status !== "cancelled" &&
        startMs >= todayStart.getTime() &&
        startMs <= todayEnd.getTime()
      );
    });

    const upcomingActivities = activities.filter(
      (a) =>
        (a.status === "planned" || a.status === "in_progress") &&
        new Date(a.startAt).getTime() >= nowMs
    );
    const nextActivity = upcomingActivities[0] ?? null;

    const needsPreparation = upcomingActivities
      .filter((a) => {
        const total = a.checklistTotal ?? 0;
        const done = a.checklistCompleted ?? 0;
        return total > done || Boolean(a.preparationNotes?.trim());
      })
      .slice(0, 6);

    const overdueActivities = activities.filter((a) => {
      if (a.status === "completed" || a.status === "cancelled") return false;
      const endMs = new Date(a.endAt || a.startAt).getTime();
      return a.status === "overdue" || endMs < nowMs;
    });

    const nearestDeadlines = [
      ...projects
        .filter((p) => p.deadline && p.status !== "completed" && p.status !== "cancelled")
        .map((p) => ({
          id: p.id,
          type: "project" as const,
          title: p.title,
          deadline: p.deadline!,
          priority: p.priority,
          progress: p.progress,
        })),
      ...activities
        .filter(
          (a) =>
            (a.priority === "high" || a.priority === "urgent") &&
            a.status !== "completed" &&
            a.status !== "cancelled" &&
            new Date(a.startAt).getTime() >= nowMs
        )
        .slice(0, 5)
        .map((a) => ({
          id: a.id,
          type: "activity" as const,
          title: a.title,
          deadline: a.startAt,
          priority: a.priority,
          progress:
            a.checklistTotal && a.checklistTotal > 0
              ? Math.round(((a.checklistCompleted ?? 0) / a.checklistTotal) * 100)
              : null,
        })),
    ]
      .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime())
      .slice(0, 6);

    const weekActivities = activities.filter((a) => {
      const startMs = new Date(a.startAt).getTime();
      return (
        a.status !== "cancelled" &&
        startMs >= todayStart.getTime() &&
        startMs < weekEndMs
      );
    });

    // Build 7-day bar chart data
    const weeklySeries: Array<{
      dateKey: string;
      label: string;
      total: number;
      completed: number;
    }> = [];
    for (let i = 0; i < 7; i++) {
      const dayDate = new Date(todayStart.getTime() + i * 24 * 60 * 60 * 1000);
      const key = formatLocalDateKey(dayDate, tz);
      const label = new Intl.DateTimeFormat("id-ID", {
        timeZone: tz,
        weekday: "short",
      }).format(dayDate);
      const inDay = activities.filter(
        (a) =>
          a.status !== "cancelled" &&
          formatLocalDateKey(new Date(a.startAt), tz) === key
      );
      weeklySeries.push({
        dateKey: key,
        label,
        total: inDay.length,
        completed: inDay.filter((a) => a.status === "completed").length,
      });
    }

    const totalNonCancelled = activities.filter((a) => a.status !== "cancelled").length;
    const completedTotal = activities.filter((a) => a.status === "completed").length;
    const completionRate =
      totalNonCancelled > 0
        ? Math.round((completedTotal / totalNonCancelled) * 100)
        : 0;

    return NextResponse.json({
      timezone: tz,
      todayKey,
      stats: {
        todayCount: todayActivities.length,
        todayCompleted: todayActivities.filter((a) => a.status === "completed").length,
        weekCount: weekActivities.length,
        overdueCount: overdueActivities.length,
        completedTotal,
        totalActivities: totalNonCancelled,
        completionRate,
        pendingChecklistsCount: incompleteChecklists.length,
        activeProjectsCount: projects.filter(
          (p) => p.status === "planned" || p.status === "in_progress"
        ).length,
      },
      todayActivities,
      nextActivity,
      needsPreparation,
      overdueActivities: overdueActivities.slice(0, 8),
      nearestDeadlines,
      weeklySeries,
      usage,
      quotas: PLAN_QUOTAS[profile.plan] ?? PLAN_QUOTAS.free,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
