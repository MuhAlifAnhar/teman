import { COLLECTIONS, DEFAULT_NOTIFICATION_SETTINGS } from "../constants";
import {
  formatIndonesianTime,
  formatLocalDateKey,
  getRelativeTimeLabel,
} from "../datetime";
import { getAdminDb, getAdminMessaging } from "../firebase/admin";
import type {
  Activity,
  ChecklistItem,
  NotificationCategory,
  NotificationSettings,
  PushNotificationLog,
  UserDevice,
} from "../types";

const INVALID_TOKEN_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
  "messaging/mismatched-credential",
]);

export function maskTokenPreview(token: string): string {
  if (!token || token.length < 12) return "••••";
  return `…${token.slice(-8)}`;
}

export async function getUserNotificationSettings(
  uid: string
): Promise<NotificationSettings> {
  const db = getAdminDb();
  const snap = await db
    .collection(COLLECTIONS.USERS)
    .doc(uid)
    .collection("settings")
    .doc("notifications")
    .get();
  const now = new Date().toISOString();
  if (!snap.exists) {
    return {
      ...DEFAULT_NOTIFICATION_SETTINGS,
      updatedAt: now,
    };
  }
  return {
    ...DEFAULT_NOTIFICATION_SETTINGS,
    ...(snap.data() as Partial<NotificationSettings>),
    updatedAt: (snap.data() as NotificationSettings).updatedAt || now,
  };
}

export function isPushCategoryEnabled(
  settings: NotificationSettings,
  category: NotificationCategory
): boolean {
  switch (category) {
    case "activity_reminder":
      return settings.activityReminderEnabled;
    case "deadline_reminder":
      return settings.deadlineReminderEnabled;
    case "preparation_reminder":
      return settings.preparationReminderEnabled;
    case "daily_briefing":
      return settings.dailyBriefingEnabled;
    case "project_update":
      return settings.projectUpdateEnabled;
    case "schedule_conflict":
      return settings.scheduleConflictEnabled;
    case "system_notification":
      return settings.systemNotificationEnabled;
    default:
      return true;
  }
}

/**
 * Bentuk judul dan isi push notification sesuai contoh Addendum PRD v1.1.
 */
export function buildPushNotificationCopy(params: {
  activity: Activity;
  checklists: ChecklistItem[];
  category?: NotificationCategory;
  reminderLabel: string;
  timeZone: string;
}): { title: string; body: string; category: NotificationCategory; url: string } {
  const { activity, checklists, reminderLabel, timeZone } = params;
  const now = new Date();
  const startDate = new Date(activity.startAt);
  const todayKey = formatLocalDateKey(now, timeZone);
  const tomorrowKey = formatLocalDateKey(
    new Date(now.getTime() + 24 * 60 * 60 * 1000),
    timeZone
  );
  const activityKey = formatLocalDateKey(startDate, timeZone);
  const timeText = activity.allDay
    ? "sepanjang hari"
    : `pukul ${formatIndonesianTime(activity.startAt, timeZone, false)}`;

  const totalCl = checklists.length;
  const doneCl = checklists.filter((c) => c.isCompleted).length;
  const pendingCl = Math.max(0, totalCl - doneCl);
  const pct = totalCl > 0 ? Math.round((doneCl / totalCl) * 100) : 100;

  let category: NotificationCategory = params.category ?? "activity_reminder";
  if (!params.category && pendingCl > 0 && activityKey === tomorrowKey) {
    category = "preparation_reminder";
  }

  let title = "TEMAN — Pengingat Aktivitas";
  if (category === "deadline_reminder") {
    title = `TEMAN — Deadline ${getRelativeTimeLabel(activity.startAt, now)}`;
  } else if (category === "preparation_reminder") {
    title = "TEMAN — Persiapan Belum Selesai";
  } else if (activityKey === tomorrowKey) {
    title = "TEMAN — Aktivitas Besok";
  } else if (activityKey === todayKey) {
    title = "TEMAN — Aktivitas Hari Ini";
  } else if (reminderLabel) {
    title = `TEMAN — ${reminderLabel.replace(/\s*\([^)]*\)/g, "").slice(0, 48)}`;
  }

  const parts: string[] = [];
  if (activityKey === tomorrowKey) {
    parts.push(`Besok ${timeText}: ${activity.title}.`);
  } else if (activityKey === todayKey) {
    parts.push(`Hari ini ${timeText}: ${activity.title}.`);
  } else {
    parts.push(`${activity.title} (${timeText}).`);
  }

  if (activity.description?.trim()) {
    parts.push(activity.description.trim().slice(0, 90));
  }

  if (totalCl > 0 && pendingCl > 0) {
    if (category === "deadline_reminder") {
      parts.push(`Progress checklist masih ${pct}%.`);
    } else {
      parts.push(`Masih ada ${pendingCl} checklist yang belum diselesaikan.`);
    }
  }

  return {
    title,
    body: parts.join(" ").slice(0, 260),
    category,
    url: `/activities/${activity.id}`,
  };
}

async function writePushLog(log: Omit<PushNotificationLog, "id">) {
  const db = getAdminDb();
  const ref = db.collection(COLLECTIONS.PUSH_NOTIFICATION_LOGS).doc();
  await ref.set({ ...log, id: ref.id });
}

export interface SendPushResult {
  totalDevices: number;
  sentCount: number;
  failedCount: number;
  invalidTokenCount: number;
  skippedReason?: string;
}

export async function sendPushToUserDevices(params: {
  userId: string;
  title: string;
  body: string;
  url: string;
  category: NotificationCategory;
  activityId?: string | null;
  reminderId?: string | null;
  tag?: string;
  targetDeviceId?: string;
  bypassPreferences?: boolean;
}): Promise<SendPushResult> {
  const db = getAdminDb();
  const nowIso = new Date().toISOString();

  if (!params.bypassPreferences) {
    const settings = await getUserNotificationSettings(params.userId);
    if (!settings.pushEnabled) {
      return {
        totalDevices: 0,
        sentCount: 0,
        failedCount: 0,
        invalidTokenCount: 0,
        skippedReason: "Push notification dinonaktifkan oleh pengguna.",
      };
    }
    if (!isPushCategoryEnabled(settings, params.category)) {
      return {
        totalDevices: 0,
        sentCount: 0,
        failedCount: 0,
        invalidTokenCount: 0,
        skippedReason: `Kategori ${params.category} dinonaktifkan oleh pengguna.`,
      };
    }
  }

  const devicesRef = db
    .collection(COLLECTIONS.USERS)
    .doc(params.userId)
    .collection("devices");

  const snap = params.targetDeviceId
    ? await devicesRef.where("deviceId", "==", params.targetDeviceId).get()
    : await devicesRef.where("isActive", "==", true).get();

  const devices = snap.docs
    .map((d) => d.data() as UserDevice)
    .filter((d) => Boolean(d.fcmToken) && d.notificationPermission === "granted");

  if (devices.length === 0) {
    await writePushLog({
      userId: params.userId,
      activityId: params.activityId ?? null,
      reminderId: params.reminderId ?? null,
      deviceId: params.targetDeviceId ?? "none",
      category: params.category,
      title: params.title,
      body: params.body,
      status: "skipped",
      sentAt: nowIso,
      errorMessage: "Tidak ada perangkat aktif yang terdaftar untuk FCM push.",
    });
    return {
      totalDevices: 0,
      sentCount: 0,
      failedCount: 0,
      invalidTokenCount: 0,
      skippedReason: "Tidak ada perangkat aktif terdaftar.",
    };
  }

  const tokens = devices.map((d) => d.fcmToken);
  const messaging = getAdminMessaging();

  const multicastResponse = await messaging.sendEachForMulticast({
    tokens,
    data: {
      title: params.title,
      body: params.body,
      url: params.url,
      activityId: params.activityId ?? "",
      reminderId: params.reminderId ?? "",
      category: params.category,
      tag: params.tag ?? params.reminderId ?? `teman-${Date.now()}`,
    },
    webpush: {
      headers: {
        Urgency: "high",
        TTL: "86400",
      },
      fcmOptions: {
        link: params.url,
      },
    },
  });

  let sentCount = 0;
  let failedCount = 0;
  let invalidTokenCount = 0;

  await Promise.all(
    multicastResponse.responses.map(async (resp, idx) => {
      const device = devices[idx];
      if (resp.success) {
        sentCount += 1;
        await Promise.all([
          writePushLog({
            userId: params.userId,
            activityId: params.activityId ?? null,
            reminderId: params.reminderId ?? null,
            deviceId: device.deviceId,
            category: params.category,
            title: params.title,
            body: params.body,
            status: "sent",
            sentAt: nowIso,
            errorMessage: null,
          }),
          devicesRef.doc(device.deviceId).set(
            { lastSeenAt: nowIso, updatedAt: nowIso },
            { merge: true }
          ),
        ]);
      } else {
        const code = resp.error?.code || "";
        const errMsg = resp.error?.message || code || "Gagal mengirim push FCM.";
        const isInvalid = INVALID_TOKEN_CODES.has(code);

        if (isInvalid) {
          invalidTokenCount += 1;
          await devicesRef.doc(device.deviceId).set(
            {
              isActive: false,
              updatedAt: nowIso,
            },
            { merge: true }
          );
        } else {
          failedCount += 1;
        }

        await writePushLog({
          userId: params.userId,
          activityId: params.activityId ?? null,
          reminderId: params.reminderId ?? null,
          deviceId: device.deviceId,
          category: params.category,
          title: params.title,
          body: params.body,
          status: isInvalid ? "invalid_token" : "failed",
          sentAt: nowIso,
          errorMessage: errMsg.slice(0, 300),
        });
      }
    })
  );

  return {
    totalDevices: devices.length,
    sentCount,
    failedCount,
    invalidTokenCount,
  };
}
