import { autoCompleteAllPastActivities } from "../activities/auto-complete";
import { COLLECTIONS, DEFAULT_REMINDER_OFFSETS, PLAN_QUOTAS } from "../constants";
import { sha256Hex } from "../crypto";
import { applyQuietHours, formatOffsetLabel } from "../datetime";
import { getAdminDb } from "../firebase/admin";
import {
  buildPushNotificationCopy,
  getUserNotificationSettings,
  sendPushToUserDevices,
} from "../integrations/fcm";
import {
  buildReminderWhatsAppMessage,
  sendWhatsAppGroupMessage,
  sendWhatsAppMessage,
} from "../integrations/whatsapp";
import { incrementUsageQuietly } from "../usage";
import { maskPhoneNumber } from "../utils";
import type {
  Activity,
  ChecklistItem,
  NotificationLog,
  Reminder,
  ReminderChannel,
  UserPreferences,
  UserProfile,
} from "../types";

const MAX_RETRIES = 5;
const STALE_LOCK_MS = 5 * 60 * 1000;
const BATCH_SIZE = 25;
const CONCURRENCY = 5;

export function buildReminderIdempotencyKey(params: {
  userId: string;
  activityId: string;
  channel: ReminderChannel;
  targetType: "personal" | "group";
  scheduledAtIso: string;
}): string {
  return sha256Hex(
    `${params.userId}|${params.activityId}|${params.channel}|${params.targetType}|${params.scheduledAtIso}`
  );
}

export async function cancelRemindersForActivity(
  userId: string,
  activityId: string
): Promise<number> {
  const db = getAdminDb();
  const snap = await db
    .collection(COLLECTIONS.REMINDERS)
    .where("userId", "==", userId)
    .where("activityId", "==", activityId)
    .get();

  const now = new Date().toISOString();
  let cancelled = 0;
  const batch = db.batch();
  for (const doc of snap.docs) {
    const r = doc.data() as Reminder;
    if (r.status === "pending" || r.status === "failed" || r.status === "processing") {
      batch.update(doc.ref, {
        status: "cancelled",
        lockedBy: null,
        processingStartedAt: null,
        updatedAt: now,
      });
      cancelled += 1;
    }
  }
  if (cancelled > 0) {
    await batch.commit();
  }
  return cancelled;
}

/**
 * Menghitung ulang seluruh reminder untuk satu aktivitas secara idempoten.
 * - Membatalkan reminder pending/failed lama.
 * - Menormalisasi dan menghapus duplikat offset (mis. 1 hari dan 24 jam -> 1440 menit).
 * - Menghormati quiet hours pengguna.
 */
export async function recomputeRemindersForActivity(params: {
  activity: Activity;
  preferences: UserPreferences;
  plan?: "free" | "premium";
  customOffsetsMinutes?: number[];
}): Promise<{ created: number; cancelled: number }> {
  const { activity, preferences, plan = "free", customOffsetsMinutes } = params;
  const cancelled = await cancelRemindersForActivity(activity.userId, activity.id);

  if (activity.status === "cancelled" || activity.status === "completed") {
    return { created: 0, cancelled };
  }

  const startMs = new Date(activity.startAt).getTime();
  const nowMs = Date.now();
  if (Number.isNaN(startMs) || startMs <= nowMs) {
    return { created: 0, cancelled };
  }

  const quota = PLAN_QUOTAS[plan] ?? PLAN_QUOTAS.free;

  // Bangun daftar offset unik (dalam menit) agar 1 hari (1440m) dan 24 jam (1440m) tidak ganda
  const uniqueMap = new Map<number, { label: string; channels: ReminderChannel[] }>();
  if (customOffsetsMinutes && customOffsetsMinutes.length > 0) {
    for (const rawMin of customOffsetsMinutes) {
      const m = Math.round(rawMin);
      if (m <= 0) continue;
      if (!uniqueMap.has(m)) {
        uniqueMap.set(m, {
          label: formatOffsetLabel(m),
          channels: ["whatsapp"],
        });
      }
    }
  } else {
    const configured =
      preferences.defaultReminderOffsets?.length > 0
        ? preferences.defaultReminderOffsets
        : DEFAULT_REMINDER_OFFSETS;
    for (const cfg of configured) {
      if (!cfg.enabled) continue;
      const m = Math.round(cfg.offsetMinutes);
      if (m <= 0) continue;
      const channels =
        cfg.channels && cfg.channels.length > 0 ? cfg.channels : (["whatsapp"] as ReminderChannel[]);
      if (!uniqueMap.has(m)) {
        uniqueMap.set(m, { label: cfg.label || formatOffsetLabel(m), channels });
      }
    }
  }

  const sortedOffsets = Array.from(uniqueMap.entries())
    .sort((a, b) => b[0] - a[0])
    .slice(0, quota.maxRemindersPerActivity);

  const db = getAdminDb();
  const notifSettings = await getUserNotificationSettings(activity.userId);
  const autoIncludePush =
    notifSettings.pushEnabled && notifSettings.activityReminderEnabled;
  const tz = activity.timezone || preferences.timezone || "Asia/Makassar";
  const nowIso = new Date().toISOString();
  const seenKeys = new Set<string>();
  const batch = db.batch();
  let created = 0;

  for (const [offsetMinutes, info] of sortedOffsets) {
    const originalDate = new Date(startMs - offsetMinutes * 60 * 1000);
    if (originalDate.getTime() <= nowMs - 60_000) {
      // Sudah lewat sebelum jadwal dibuat
      continue;
    }

    const effectiveQuietHours = notifSettings.quietHoursEnabled
      ? {
          enabled: true,
          start: notifSettings.quietHoursStart,
          end: notifSettings.quietHoursEnd,
          behavior: preferences.quietHours?.behavior ?? ("defer" as const),
        }
      : preferences.quietHours;

    const adjustedDate = applyQuietHours(originalDate, effectiveQuietHours, tz);
    if (!adjustedDate) continue;
    if (adjustedDate.getTime() > startMs) continue; // Jangan setelah aktivitas dimulai

    const scheduledAtIso = adjustedDate.toISOString();
    const originalScheduledAtIso = originalDate.toISOString();

    const channelSet = new Set<ReminderChannel>(info.channels);
    if (autoIncludePush) {
      channelSet.add("push");
    }

    for (const channel of channelSet) {
      const idempotencyKey = buildReminderIdempotencyKey({
        userId: activity.userId,
        activityId: activity.id,
        channel,
        targetType: "personal",
        scheduledAtIso,
      });

      // Deduplikasi ganda berbasis waktu absolut
      if (seenKeys.has(idempotencyKey)) continue;
      seenKeys.add(idempotencyKey);

      const docId = idempotencyKey.slice(0, 32);
      const ref = db.collection(COLLECTIONS.REMINDERS).doc(docId);
      const reminder: Reminder = {
        id: docId,
        userId: activity.userId,
        activityId: activity.id,
        checklistId: null,
        label: info.label,
        offsetMinutes,
        scheduledAt: scheduledAtIso,
        originalScheduledAt: originalScheduledAtIso,
        channel,
        targetType: "personal",
        status: "pending",
        retryCount: 0,
        maxRetries: MAX_RETRIES,
        nextRetryAt: null,
        processingStartedAt: null,
        lockedBy: null,
        sentAt: null,
        errorMessage: null,
        idempotencyKey,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      batch.set(ref, reminder, { merge: false });
      created += 1;
    }
  }

  if (created > 0) {
    await batch.commit();
    await incrementUsageQuietly(activity.userId, "remindersCount", created);
  }

  return { created, cancelled };
}

async function claimReminderTransaction(
  reminderId: string,
  workerId: string
): Promise<Reminder | null> {
  const db = getAdminDb();
  const ref = db.collection(COLLECTIONS.REMINDERS).doc(reminderId);
  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return null;
    const r = snap.data() as Reminder;

    if (r.status === "sent" || r.status === "cancelled") return null;

    if (r.status === "processing") {
      const startedMs = r.processingStartedAt
        ? new Date(r.processingStartedAt).getTime()
        : 0;
      if (now - startedMs < STALE_LOCK_MS) {
        return null; // Masih dikunci worker lain
      }
    }

    if (r.nextRetryAt && new Date(r.nextRetryAt).getTime() > now) {
      return null;
    }

    if (new Date(r.scheduledAt).getTime() > now) {
      return null;
    }

    tx.update(ref, {
      status: "processing",
      lockedBy: workerId,
      processingStartedAt: nowIso,
      updatedAt: nowIso,
    });

    return { ...r, status: "processing", lockedBy: workerId, processingStartedAt: nowIso };
  });
}

async function writeNotificationLog(log: Omit<NotificationLog, "id">) {
  const db = getAdminDb();
  const ref = db.collection(COLLECTIONS.NOTIFICATION_LOGS).doc();
  await ref.set({ ...log, id: ref.id });
}

async function executeSingleReminder(reminder: Reminder): Promise<"sent" | "failed" | "skipped"> {
  const db = getAdminDb();
  const reminderRef = db.collection(COLLECTIONS.REMINDERS).doc(reminder.id);
  const nowIso = new Date().toISOString();

  // Ambil aktivitas, profil pengguna, preferensi, dan checklist
  const [actSnap, userSnap, prefsSnap, checklistSnap] = await Promise.all([
    db.collection(COLLECTIONS.ACTIVITIES).doc(reminder.activityId).get(),
    db.collection(COLLECTIONS.USERS).doc(reminder.userId).get(),
    db
      .collection(COLLECTIONS.USERS)
      .doc(reminder.userId)
      .collection("settings")
      .doc("preferences")
      .get(),
    db
      .collection(COLLECTIONS.CHECKLISTS)
      .where("userId", "==", reminder.userId)
      .where("activityId", "==", reminder.activityId)
      .get(),
  ]);

  if (!actSnap.exists) {
    await reminderRef.update({
      status: "cancelled",
      errorMessage: "Aktivitas sudah dihapus.",
      lockedBy: null,
      processingStartedAt: null,
      updatedAt: nowIso,
    });
    return "skipped";
  }

  const activity = { ...(actSnap.data() as Activity), id: actSnap.id };
  if (activity.status === "cancelled" || activity.status === "completed") {
    await reminderRef.update({
      status: "cancelled",
      errorMessage: `Aktivitas berstatus ${activity.status}.`,
      lockedBy: null,
      processingStartedAt: null,
      updatedAt: nowIso,
    });
    return "skipped";
  }

  const user = userSnap.exists ? (userSnap.data() as UserProfile) : null;
  const prefs = prefsSnap.exists ? (prefsSnap.data() as UserPreferences) : null;
  const checklists = checklistSnap.docs.map(
    (d) => ({ ...(d.data() as ChecklistItem), id: d.id })
  );
  const timeZone = activity.timezone || prefs?.timezone || user?.timezone || "Asia/Makassar";

  const message = buildReminderWhatsAppMessage({
    activity,
    checklists,
    reminderLabel: reminder.label,
    timeZone,
    userName: user?.name,
  });

  if (reminder.channel === "whatsapp") {
    if (!prefs?.whatsappEnabled) {
      await reminderRef.update({
        status: "cancelled",
        errorMessage: "Notifikasi WhatsApp dinonaktifkan oleh pengguna.",
        lockedBy: null,
        processingStartedAt: null,
        updatedAt: nowIso,
      });
      await writeNotificationLog({
        userId: reminder.userId,
        activityId: reminder.activityId,
        reminderId: reminder.id,
        channel: "whatsapp",
        recipientMasked: maskPhoneNumber(user?.phoneNumber),
        message,
        status: "skipped",
        providerResponse: null,
        sentAt: nowIso,
        errorMessage: "Notifikasi WhatsApp dinonaktifkan.",
      });
      return "skipped";
    }

    const useGroup = reminder.targetType === "group" && Boolean(prefs?.whatsappGroupId);
    const target = useGroup ? prefs!.whatsappGroupId! : user?.phoneNumber;

    if (!target) {
      await reminderRef.update({
        status: "failed",
        errorMessage: "Nomor WhatsApp pengguna belum dikonfigurasi.",
        lockedBy: null,
        processingStartedAt: null,
        updatedAt: nowIso,
      });
      await writeNotificationLog({
        userId: reminder.userId,
        activityId: reminder.activityId,
        reminderId: reminder.id,
        channel: "whatsapp",
        recipientMasked: "-",
        message,
        status: "failed",
        providerResponse: null,
        sentAt: nowIso,
        errorMessage: "Nomor WhatsApp belum dikonfigurasi.",
      });
      return "failed";
    }

    const result = useGroup
      ? await sendWhatsAppGroupMessage(target, message)
      : await sendWhatsAppMessage(target, message);

    if (result.ok) {
      await reminderRef.update({
        status: "sent",
        sentAt: nowIso,
        errorMessage: null,
        lockedBy: null,
        processingStartedAt: null,
        updatedAt: nowIso,
      });
      await writeNotificationLog({
        userId: reminder.userId,
        activityId: reminder.activityId,
        reminderId: reminder.id,
        channel: "whatsapp",
        recipientMasked: useGroup ? "GROUP" : maskPhoneNumber(target),
        message,
        status: "sent",
        providerResponse: result.rawResponse,
        sentAt: nowIso,
        errorMessage: null,
      });
      await incrementUsageQuietly(reminder.userId, "whatsappSentCount", 1);
      return "sent";
    }

    // Retry dengan exponential backoff
    const nextRetryCount = (reminder.retryCount ?? 0) + 1;
    const isExhausted = nextRetryCount >= (reminder.maxRetries ?? MAX_RETRIES);
    const backoffMinutes = Math.min(120, Math.pow(2, nextRetryCount) * 2);
    const nextRetryAt = isExhausted
      ? null
      : new Date(Date.now() + backoffMinutes * 60 * 1000).toISOString();

    await reminderRef.update({
      status: isExhausted ? "failed" : "pending",
      retryCount: nextRetryCount,
      nextRetryAt,
      errorMessage: result.errorMessage || "Gagal mengirim pesan WhatsApp.",
      lockedBy: null,
      processingStartedAt: null,
      updatedAt: nowIso,
    });
    await writeNotificationLog({
      userId: reminder.userId,
      activityId: reminder.activityId,
      reminderId: reminder.id,
      channel: "whatsapp",
      recipientMasked: useGroup ? "GROUP" : maskPhoneNumber(target),
      message,
      status: "failed",
      providerResponse: result.rawResponse,
      sentAt: nowIso,
      errorMessage: result.errorMessage || "Pengiriman gagal.",
    });
    return "failed";
  }

  // Kanal Web Push Notification (FCM)
  if (reminder.channel === "push") {
    const pushCopy = buildPushNotificationCopy({
      activity,
      checklists,
      category: reminder.notificationCategory,
      reminderLabel: reminder.label,
      timeZone,
    });

    const pushRes = await sendPushToUserDevices({
      userId: reminder.userId,
      title: pushCopy.title,
      body: pushCopy.body,
      url: pushCopy.url,
      category: pushCopy.category,
      activityId: activity.id,
      reminderId: reminder.id,
      tag: reminder.idempotencyKey,
    });

    if (pushRes.skippedReason) {
      await reminderRef.update({
        status: "cancelled",
        errorMessage: pushRes.skippedReason,
        lockedBy: null,
        processingStartedAt: null,
        updatedAt: nowIso,
      });
      return "skipped";
    }

    if (pushRes.sentCount > 0) {
      await reminderRef.update({
        status: "sent",
        sentAt: nowIso,
        errorMessage:
          pushRes.failedCount > 0 || pushRes.invalidTokenCount > 0
            ? `${pushRes.sentCount} terkirim, ${pushRes.failedCount} gagal, ${pushRes.invalidTokenCount} token kedaluwarsa.`
            : null,
        lockedBy: null,
        processingStartedAt: null,
        updatedAt: nowIso,
      });
      return "sent";
    }

    const nextRetryCount = (reminder.retryCount ?? 0) + 1;
    const isExhausted = nextRetryCount >= (reminder.maxRetries ?? MAX_RETRIES);
    const backoffMinutes = Math.min(120, Math.pow(2, nextRetryCount) * 2);
    const nextRetryAt = isExhausted
      ? null
      : new Date(Date.now() + backoffMinutes * 60 * 1000).toISOString();

    await reminderRef.update({
      status: isExhausted ? "failed" : "pending",
      retryCount: nextRetryCount,
      nextRetryAt,
      errorMessage: "Pengiriman push FCM gagal pada semua perangkat aktif.",
      lockedBy: null,
      processingStartedAt: null,
      updatedAt: nowIso,
    });
    return "failed";
  }

  // Kanal email belum dihubungkan ke penyedia SMTP pada konfigurasi saat ini
  await reminderRef.update({
    status: "cancelled",
    errorMessage: `Kanal ${reminder.channel} belum diaktifkan pada server.`,
    lockedBy: null,
    processingStartedAt: null,
    updatedAt: nowIso,
  });
  await writeNotificationLog({
    userId: reminder.userId,
    activityId: reminder.activityId,
    reminderId: reminder.id,
    channel: reminder.channel,
    recipientMasked: "-",
    message,
    status: "skipped",
    providerResponse: null,
    sentAt: nowIso,
    errorMessage: `Kanal ${reminder.channel} belum diaktifkan pada server.`,
  });
  return "skipped";
}

export async function processDueReminders(options?: {
  maxTotal?: number;
  workerId?: string;
}) {
  const maxTotal = Math.min(200, Math.max(1, options?.maxTotal ?? 50));
  const workerId = options?.workerId ?? `worker-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const db = getAdminDb();
  const nowIso = new Date().toISOString();

  let scanned = 0;
  let claimed = 0;
  let sent = 0;
  let failed = 0;
  let skipped = 0;

  // Gunakan composite index (status ASC, scheduledAt ASC) yang sudah ter-deploy
  // agar saat tidak ada reminder jatuh tempo, read Firestore minimal (hemat kuota Spark 50K/hari).
  const [pendingSnap, processingSnap] = await Promise.all([
    db
      .collection(COLLECTIONS.REMINDERS)
      .where("status", "==", "pending")
      .where("scheduledAt", "<=", nowIso)
      .orderBy("scheduledAt", "asc")
      .limit(maxTotal)
      .get(),
    db
      .collection(COLLECTIONS.REMINDERS)
      .where("status", "==", "processing")
      .where("scheduledAt", "<=", nowIso)
      .orderBy("scheduledAt", "asc")
      .limit(BATCH_SIZE)
      .get(),
  ]);

  const dueDocs = [...pendingSnap.docs, ...processingSnap.docs]
    .sort((a, b) => {
      const ta = new Date((a.data() as Reminder).scheduledAt).getTime();
      const tb = new Date((b.data() as Reminder).scheduledAt).getTime();
      return ta - tb;
    })
    .slice(0, maxTotal);

  scanned = dueDocs.length;

  const claimedBatch: Reminder[] = [];
  for (const doc of dueDocs) {
    const c = await claimReminderTransaction(doc.id, workerId);
    if (c) {
      claimedBatch.push(c);
      claimed += 1;
    }
  }

  // Batasi concurrency
  for (let i = 0; i < claimedBatch.length; i += CONCURRENCY) {
    const slice = claimedBatch.slice(i, i + CONCURRENCY);
    const outcomes = await Promise.all(
      slice.map(async (r) => {
        try {
          return await executeSingleReminder(r);
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Error eksekusi reminder";
          await db.collection(COLLECTIONS.REMINDERS).doc(r.id).update({
            status: "pending",
            retryCount: (r.retryCount ?? 0) + 1,
            nextRetryAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
            errorMessage: msg.slice(0, 300),
            lockedBy: null,
            processingStartedAt: null,
            updatedAt: new Date().toISOString(),
          });
          return "failed" as const;
        }
      })
    );
    for (const o of outcomes) {
      if (o === "sent") sent += 1;
      else if (o === "failed") failed += 1;
      else skipped += 1;
    }
  }

  // Jalankan auto-complete aktivitas lewat sekali per jam agar hemat read Firestore Spark
  let autoCompleted = { updatedActivities: 0, updatedChecklists: 0 };
  if (new Date().getUTCMinutes() < 5) {
    try {
      autoCompleted = await autoCompleteAllPastActivities();
    } catch (err) {
      console.error("[TEMAN Scheduler] Auto-complete error:", err);
    }
  }

  return {
    workerId,
    scanned,
    claimed,
    sent,
    failed,
    skipped,
    autoCompleted,
    processedAt: nowIso,
  };
}
