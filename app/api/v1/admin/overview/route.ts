import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import { handleApiError, requireAdmin } from "@/lib/auth/server";
import { getCurrentMonthKey } from "@/lib/datetime";
import { getSystemEnvStatus } from "@/lib/env";
import { getAdminDb } from "@/lib/firebase/admin";
import { maskUid } from "@/lib/utils";
import type { AdminOverviewStats, MonthlyUsage, NotificationLog, UserProfile } from "@/lib/types";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const db = getAdminDb();
    const month = getCurrentMonthKey();
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

    // PENTING (sesuai PRD): Gunakan agregasi .count() saja agar admin TIDAK membaca
    // isi aktivitas pribadi pengguna tanpa dasar operasional & otorisasi eksplisit.
    const [
      usersSnap,
      totalActivitiesAgg,
      totalProjectsAgg,
      sentLogsAgg,
      failedLogsAgg,
      skippedLogsAgg,
      pendingRemindersAgg,
      failedRemindersAgg,
      usageMonthSnap,
      recentFailuresSnap,
    ] = await Promise.all([
      db.collection(COLLECTIONS.USERS).limit(1000).get(),
      db.collection(COLLECTIONS.ACTIVITIES).count().get(),
      db.collection(COLLECTIONS.PROJECTS).count().get(),
      db
        .collection(COLLECTIONS.NOTIFICATION_LOGS)
        .where("status", "==", "sent")
        .count()
        .get(),
      db
        .collection(COLLECTIONS.NOTIFICATION_LOGS)
        .where("status", "==", "failed")
        .count()
        .get(),
      db
        .collection(COLLECTIONS.NOTIFICATION_LOGS)
        .where("status", "==", "skipped")
        .count()
        .get(),
      db
        .collection(COLLECTIONS.REMINDERS)
        .where("status", "==", "pending")
        .count()
        .get(),
      db
        .collection(COLLECTIONS.REMINDERS)
        .where("status", "==", "failed")
        .count()
        .get(),
      db
        .collection(COLLECTIONS.USAGE_MONTHLY)
        .where("month", "==", month)
        .limit(1000)
        .get(),
      db
        .collection(COLLECTIONS.NOTIFICATION_LOGS)
        .where("status", "==", "failed")
        .limit(50)
        .get(),
    ]);

    let freeCount = 0;
    let premiumCount = 0;
    let activeUsersLast30Days = 0;
    for (const d of usersSnap.docs) {
      const u = d.data() as UserProfile;
      if (u.plan === "premium") premiumCount += 1;
      else freeCount += 1;
      if ((u.updatedAt || u.createdAt) >= thirtyDaysAgo) {
        activeUsersLast30Days += 1;
      }
    }

    let aiRequestsCurrentMonth = 0;
    let whatsappSentCurrentMonth = 0;
    let googleSyncCurrentMonth = 0;
    for (const d of usageMonthSnap.docs) {
      const u = d.data() as MonthlyUsage;
      aiRequestsCurrentMonth += Number(u.aiRequestsCount ?? 0);
      whatsappSentCurrentMonth += Number(u.whatsappSentCount ?? 0);
      googleSyncCurrentMonth += Number(u.googleSyncCount ?? 0);
    }

    const stats: AdminOverviewStats = {
      totalUsers: usersSnap.size,
      activeUsersLast30Days,
      planBreakdown: {
        free: freeCount,
        premium: premiumCount,
      },
      totalActivitiesCount: totalActivitiesAgg.data().count,
      totalProjectsCount: totalProjectsAgg.data().count,
      notifications: {
        sent: sentLogsAgg.data().count,
        failed: failedLogsAgg.data().count,
        skipped: skippedLogsAgg.data().count,
        pendingReminders: pendingRemindersAgg.data().count,
        failedReminders: failedRemindersAgg.data().count,
      },
      aiRequestsCurrentMonth,
      whatsappSentCurrentMonth,
      googleSyncCurrentMonth,
      systemEnvStatus: getSystemEnvStatus(),
      recentDeliveryFailures: recentFailuresSnap.docs
        .map((d) => {
          const l = d.data() as NotificationLog;
          return {
            id: d.id,
            channel: l.channel,
            errorMessage: l.errorMessage,
            sentAt: l.sentAt,
            userIdMasked: maskUid(l.userId),
          };
        })
        .sort((a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime())
        .slice(0, 15),
    };

    return NextResponse.json(stats);
  } catch (err) {
    return handleApiError(err);
  }
}
