import { COLLECTIONS } from "../constants";
import { getAdminDb } from "../firebase/admin";
import type { Activity, ChecklistItem, Reminder } from "../types";

const MAX_BATCH_OPS = 400;

interface BatchOp {
  ref: FirebaseFirestore.DocumentReference;
  data: Record<string, unknown>;
}

async function commitUpdatesInChunks(
  db: FirebaseFirestore.Firestore,
  ops: BatchOp[]
): Promise<void> {
  for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
    const batch = db.batch();
    for (const op of ops.slice(i, i + MAX_BATCH_OPS)) {
      batch.update(op.ref, op.data);
    }
    await batch.commit();
  }
}

export function isActivityPast(
  activity: Pick<Activity, "startAt" | "endAt" | "status">,
  nowMs = Date.now()
): boolean {
  if (activity.status === "cancelled") return false;
  const targetIso = activity.endAt || activity.startAt;
  if (!targetIso) return false;
  const targetMs = new Date(targetIso).getTime();
  return !Number.isNaN(targetMs) && targetMs < nowMs;
}

export interface AutoCompleteResult {
  completedActivityIds: Set<string>;
  completedChecklistIds: Set<string>;
  updatedActivities: number;
  updatedChecklists: number;
}

/**
 * Otomatis menandai aktivitas yang sudah lewat sebagai `completed`
 * beserta seluruh checklist persiapannya (`isCompleted: true`),
 * dan membatalkan reminder pending/processing yang tersisa.
 *
 * Menerima data yang sudah diambil (prefetched) agar tidak menambah read Firestore.
 */
export async function autoCompletePastForUser(
  uid: string,
  options?: {
    activities?: Activity[];
    checklists?: ChecklistItem[];
    nowMs?: number;
  }
): Promise<AutoCompleteResult> {
  const db = getAdminDb();
  const nowMs = options?.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const activities =
    options?.activities ??
    (
      await db
        .collection(COLLECTIONS.ACTIVITIES)
        .where("userId", "==", uid)
        .limit(500)
        .get()
    ).docs.map((d) => ({ ...(d.data() as Activity), id: d.id }));

  const pastActivities = activities.filter((a) => isActivityPast(a, nowMs));
  const completedActivityIds = new Set<string>();
  const completedChecklistIds = new Set<string>();

  if (pastActivities.length === 0) {
    return {
      completedActivityIds,
      completedChecklistIds,
      updatedActivities: 0,
      updatedChecklists: 0,
    };
  }

  const pastActivityIds = new Set(pastActivities.map((a) => a.id));
  const pastActivityMap = new Map(pastActivities.map((a) => [a.id, a]));
  const activitiesNeedingStatusUpdate = pastActivities.filter(
    (a) => a.status !== "completed"
  );

  // Gunakan daftar checklist yang sudah di-fetch, atau ambil yang belum selesai saja
  const hasFullChecklists = Boolean(options?.checklists);
  const candidateChecklists = options?.checklists
    ? options.checklists.filter((c) => !c.isCompleted)
    : (
        await db
          .collection(COLLECTIONS.CHECKLISTS)
          .where("userId", "==", uid)
          .where("isCompleted", "==", false)
          .limit(500)
          .get()
      ).docs.map((d) => ({ ...(d.data() as ChecklistItem), id: d.id }));

  const checklistsToComplete = candidateChecklists.filter((c) =>
    pastActivityIds.has(c.activityId)
  );

  if (
    activitiesNeedingStatusUpdate.length === 0 &&
    checklistsToComplete.length === 0
  ) {
    return {
      completedActivityIds,
      completedChecklistIds,
      updatedActivities: 0,
      updatedChecklists: 0,
    };
  }

  // Hitung checklistCompleted & checklistTotal yang akurat untuk aktivitas terdampak
  const affectedChecklistActIds = new Set(
    checklistsToComplete.map((c) => c.activityId)
  );
  const countsByActId = new Map<string, { total: number; completed: number }>();

  if (hasFullChecklists && options?.checklists) {
    for (const actId of affectedChecklistActIds) {
      const actChecklists = options.checklists.filter(
        (c) => c.activityId === actId
      );
      countsByActId.set(actId, {
        total: actChecklists.length,
        completed: actChecklists.length,
      });
    }
  } else if (affectedChecklistActIds.size > 0) {
    await Promise.all(
      Array.from(affectedChecklistActIds).map(async (actId) => {
        const snap = await db
          .collection(COLLECTIONS.CHECKLISTS)
          .where("userId", "==", uid)
          .where("activityId", "==", actId)
          .get();
        countsByActId.set(actId, {
          total: snap.size,
          completed: snap.size,
        });
      })
    );
  }

  const ops: BatchOp[] = [];
  const activityIdsToUpdate = new Set<string>([
    ...activitiesNeedingStatusUpdate.map((a) => a.id),
    ...affectedChecklistActIds,
  ]);

  for (const actId of activityIdsToUpdate) {
    const act = pastActivityMap.get(actId);
    if (!act) continue;
    const counts = countsByActId.get(actId);
    const updateData: Record<string, unknown> = { updatedAt: nowIso };
    if (act.status !== "completed") {
      updateData.status = "completed";
      updateData.autoCompleted = true;
      completedActivityIds.add(actId);
    }
    if (counts) {
      updateData.checklistTotal = counts.total;
      updateData.checklistCompleted = counts.completed;
    }
    ops.push({
      ref: db.collection(COLLECTIONS.ACTIVITIES).doc(actId),
      data: updateData,
    });
  }

  for (const item of checklistsToComplete) {
    completedChecklistIds.add(item.id);
    ops.push({
      ref: db.collection(COLLECTIONS.CHECKLISTS).doc(item.id),
      data: {
        isCompleted: true,
        autoCompleted: true,
        updatedAt: nowIso,
      },
    });
  }

  // Batalkan reminder pending/processing/failed untuk aktivitas yang baru ditandai selesai
  if (completedActivityIds.size > 0) {
    await Promise.all(
      Array.from(completedActivityIds).map(async (actId) => {
        const rSnap = await db
          .collection(COLLECTIONS.REMINDERS)
          .where("userId", "==", uid)
          .where("activityId", "==", actId)
          .get();
        for (const doc of rSnap.docs) {
          const r = doc.data() as Reminder;
          if (
            r.status === "pending" ||
            r.status === "processing" ||
            r.status === "failed"
          ) {
            ops.push({
              ref: doc.ref,
              data: {
                status: "cancelled",
                lockedBy: null,
                processingStartedAt: null,
                errorMessage: "Aktivitas telah lewat dan otomatis ditandai selesai.",
                updatedAt: nowIso,
              },
            });
          }
        }
      })
    );
  }

  await commitUpdatesInChunks(db, ops);

  // Perbarui objek in-memory agar pemanggil tidak perlu re-read Firestore
  for (const act of pastActivities) {
    if (completedActivityIds.has(act.id)) {
      act.status = "completed";
      act.autoCompleted = true;
      act.updatedAt = nowIso;
    }
    const counts = countsByActId.get(act.id);
    if (counts) {
      act.checklistTotal = counts.total;
      act.checklistCompleted = counts.completed;
    }
  }
  for (const c of checklistsToComplete) {
    c.isCompleted = true;
    c.autoCompleted = true;
    c.updatedAt = nowIso;
  }

  return {
    completedActivityIds,
    completedChecklistIds,
    updatedActivities: completedActivityIds.size,
    updatedChecklists: completedChecklistIds.size,
  };
}

/**
 * Otomatis menyelesaikan satu aktivitas beserta seluruh checklist & reminder-nya
 * jika waktu selesainya sudah lewat.
 */
export async function autoCompleteSingleActivityIfPast(
  activity: Activity,
  checklists?: ChecklistItem[],
  reminders?: Reminder[]
): Promise<{
  activity: Activity;
  checklists?: ChecklistItem[];
  reminders?: Reminder[];
  updated: boolean;
}> {
  const nowMs = Date.now();
  if (!isActivityPast(activity, nowMs)) {
    return { activity, checklists, reminders, updated: false };
  }

  const db = getAdminDb();
  const nowIso = new Date(nowMs).toISOString();
  const statusNeedsUpdate = activity.status !== "completed";
  const allChecklists =
    checklists ??
    (
      await db
        .collection(COLLECTIONS.CHECKLISTS)
        .where("userId", "==", activity.userId)
        .where("activityId", "==", activity.id)
        .get()
    ).docs.map((d) => ({ ...(d.data() as ChecklistItem), id: d.id }));

  const unchecked = allChecklists.filter((c) => !c.isCompleted);

  if (!statusNeedsUpdate && unchecked.length === 0) {
    return { activity, checklists: allChecklists, reminders, updated: false };
  }

  const ops: BatchOp[] = [];
  const actUpdate: Record<string, unknown> = { updatedAt: nowIso };
  if (statusNeedsUpdate) {
    actUpdate.status = "completed";
    actUpdate.autoCompleted = true;
  }
  if (unchecked.length > 0) {
    actUpdate.checklistTotal = allChecklists.length;
    actUpdate.checklistCompleted = allChecklists.length;
  }
  ops.push({
    ref: db.collection(COLLECTIONS.ACTIVITIES).doc(activity.id),
    data: actUpdate,
  });

  for (const item of unchecked) {
    ops.push({
      ref: db.collection(COLLECTIONS.CHECKLISTS).doc(item.id),
      data: {
        isCompleted: true,
        autoCompleted: true,
        updatedAt: nowIso,
      },
    });
  }

  const nextReminders = reminders ? [...reminders] : undefined;
  if (statusNeedsUpdate) {
    const rList =
      reminders ??
      (
        await db
          .collection(COLLECTIONS.REMINDERS)
          .where("userId", "==", activity.userId)
          .where("activityId", "==", activity.id)
          .get()
      ).docs.map((d) => ({ ...(d.data() as Reminder), id: d.id }));

    for (const r of rList) {
      if (
        r.status === "pending" ||
        r.status === "processing" ||
        r.status === "failed"
      ) {
        ops.push({
          ref: db.collection(COLLECTIONS.REMINDERS).doc(r.id),
          data: {
            status: "cancelled",
            lockedBy: null,
            processingStartedAt: null,
            errorMessage: "Aktivitas telah lewat dan otomatis ditandai selesai.",
            updatedAt: nowIso,
          },
        });
        if (nextReminders) {
          const target = nextReminders.find((x) => x.id === r.id);
          if (target) {
            target.status = "cancelled";
            target.errorMessage = "Aktivitas telah lewat dan otomatis ditandai selesai.";
            target.updatedAt = nowIso;
          }
        }
      }
    }
  }

  await commitUpdatesInChunks(db, ops);

  const nextActivity: Activity = {
    ...activity,
    ...(statusNeedsUpdate ? { status: "completed", autoCompleted: true } : {}),
    ...(unchecked.length > 0
      ? {
          checklistTotal: allChecklists.length,
          checklistCompleted: allChecklists.length,
        }
      : {}),
    updatedAt: nowIso,
  };

  const nextChecklists = allChecklists.map((c) =>
    !c.isCompleted ? { ...c, isCompleted: true, autoCompleted: true, updatedAt: nowIso } : c
  );

  return {
    activity: nextActivity,
    checklists: nextChecklists,
    reminders: nextReminders,
    updated: true,
  };
}

/**
 * Job latar belakang untuk cron scheduler (hemat kuota Firestore Spark):
 * menandai seluruh aktivitas yang sudah lewat + checklist-nya menjadi selesai
 * meskipun pengguna belum membuka aplikasi.
 */
export async function autoCompleteAllPastActivities(): Promise<{
  updatedActivities: number;
  updatedChecklists: number;
}> {
  const db = getAdminDb();
  const nowMs = Date.now();
  const snap = await db
    .collection(COLLECTIONS.ACTIVITIES)
    .where("status", "in", ["planned", "in_progress", "overdue"])
    .limit(200)
    .get();

  const pastByUser = new Map<string, Activity[]>();
  for (const doc of snap.docs) {
    const act = { ...(doc.data() as Activity), id: doc.id };
    if (!isActivityPast(act, nowMs)) continue;
    const arr = pastByUser.get(act.userId) ?? [];
    arr.push(act);
    pastByUser.set(act.userId, arr);
  }

  let updatedActivities = 0;
  let updatedChecklists = 0;
  for (const [uid, acts] of pastByUser.entries()) {
    const res = await autoCompletePastForUser(uid, { activities: acts, nowMs });
    updatedActivities += res.updatedActivities;
    updatedChecklists += res.updatedChecklists;
  }

  return { updatedActivities, updatedChecklists };
}
