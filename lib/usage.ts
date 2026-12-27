import { FieldValue } from "firebase-admin/firestore";
import { COLLECTIONS, PLAN_QUOTAS } from "./constants";
import { AppError } from "./env";
import { getCurrentMonthKey } from "./datetime";
import { getAdminDb } from "./firebase/admin";
import type { MonthlyUsage, UserPlan } from "./types";

export type UsageMetric =
  | "activitiesCount"
  | "remindersCount"
  | "whatsappSentCount"
  | "aiRequestsCount"
  | "googleSyncCount";

export async function getUserMonthlyUsage(
  userId: string,
  month = getCurrentMonthKey()
): Promise<MonthlyUsage> {
  const db = getAdminDb();
  const docId = `${userId}_${month}`;
  const snap = await db.collection(COLLECTIONS.USAGE_MONTHLY).doc(docId).get();
  if (!snap.exists) {
    return {
      id: docId,
      userId,
      month,
      activitiesCount: 0,
      remindersCount: 0,
      whatsappSentCount: 0,
      aiRequestsCount: 0,
      googleSyncCount: 0,
      updatedAt: new Date().toISOString(),
    };
  }
  return snap.data() as MonthlyUsage;
}

export async function checkAndIncrementUsage(
  userId: string,
  plan: UserPlan,
  metric: UsageMetric,
  incrementBy = 1
): Promise<void> {
  const quotas = PLAN_QUOTAS[plan] ?? PLAN_QUOTAS.free;
  const month = getCurrentMonthKey();
  const db = getAdminDb();
  const docId = `${userId}_${month}`;
  const ref = db.collection(COLLECTIONS.USAGE_MONTHLY).doc(docId);

  const limitMap: Record<UsageMetric, number> = {
    activitiesCount: quotas.maxActivitiesPerMonth,
    remindersCount: quotas.maxActivitiesPerMonth * quotas.maxRemindersPerActivity,
    whatsappSentCount: quotas.maxWhatsappPerMonth,
    aiRequestsCount: quotas.maxAiRequestsPerMonth,
    googleSyncCount: quotas.maxGoogleSyncPerMonth,
  };

  const labelMap: Record<UsageMetric, string> = {
    activitiesCount: "aktivitas",
    remindersCount: "pengingat",
    whatsappSentCount: "pesan WhatsApp",
    aiRequestsCount: "permintaan AI",
    googleSyncCount: "sinkronisasi Google Calendar",
  };

  const maxAllowed = limitMap[metric];

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const currentVal = snap.exists ? Number((snap.data() as MonthlyUsage)[metric] ?? 0) : 0;
    if (currentVal + incrementBy > maxAllowed) {
      throw new AppError(
        `Kuota bulanan ${labelMap[metric]} untuk paket ${plan === "free" ? "Gratis" : "Premium"} telah tercapai (${currentVal}/${maxAllowed}).`,
        429,
        "QUOTA_EXCEEDED"
      );
    }
    const now = new Date().toISOString();
    if (!snap.exists) {
      tx.set(ref, {
        id: docId,
        userId,
        month,
        activitiesCount: 0,
        remindersCount: 0,
        whatsappSentCount: 0,
        aiRequestsCount: 0,
        googleSyncCount: 0,
        [metric]: incrementBy,
        updatedAt: now,
      });
    } else {
      tx.update(ref, {
        [metric]: FieldValue.increment(incrementBy),
        updatedAt: now,
      });
    }
  });
}

export async function incrementUsageQuietly(
  userId: string,
  metric: UsageMetric,
  incrementBy = 1
): Promise<void> {
  try {
    const db = getAdminDb();
    const month = getCurrentMonthKey();
    const docId = `${userId}_${month}`;
    await db
      .collection(COLLECTIONS.USAGE_MONTHLY)
      .doc(docId)
      .set(
        {
          id: docId,
          userId,
          month,
          [metric]: FieldValue.increment(incrementBy),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
  } catch {
    // Non-blocking metrics update
  }
}

/**
 * Rate limiter sederhana berbasis Firestore per user & bucket.
 */
export async function enforceRateLimit(
  userId: string,
  bucket: string,
  maxRequests: number,
  windowSeconds: number
): Promise<void> {
  const db = getAdminDb();
  const windowBucket = Math.floor(Date.now() / (windowSeconds * 1000));
  const docId = `${userId}_${bucket}_${windowBucket}`;
  const ref = db.collection(COLLECTIONS.RATE_LIMITS).doc(docId);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const count = snap.exists ? Number(snap.data()?.count ?? 0) : 0;
    if (count >= maxRequests) {
      throw new AppError(
        `Terlalu banyak permintaan. Mohon tunggu sebentar sebelum mencoba kembali.`,
        429,
        "RATE_LIMITED"
      );
    }
    tx.set(
      ref,
      {
        userId,
        bucket,
        count: count + 1,
        expiresAt: new Date(Date.now() + windowSeconds * 2000).toISOString(),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  });
}
