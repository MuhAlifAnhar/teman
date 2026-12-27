import { NextResponse } from "next/server";
import { COLLECTIONS, PLAN_QUOTAS } from "@/lib/constants";
import {
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { getAdminAuth, getAdminDb, getAdminStorage } from "@/lib/firebase/admin";
import { disconnectGoogleCalendar } from "@/lib/integrations/google-calendar";
import { getUserMonthlyUsage } from "@/lib/usage";
import { normalizePhoneNumber } from "@/lib/utils";
import { updateProfileSchema } from "@/lib/validation";

export async function GET(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const { profile, preferences } = await ensureUserDocuments(ctx);
    const usage = await getUserMonthlyUsage(ctx.uid);
    const quotas = PLAN_QUOTAS[profile.plan] ?? PLAN_QUOTAS.free;

    return NextResponse.json({
      profile,
      preferences,
      usage,
      quotas,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const { profile, preferences } = await ensureUserDocuments(ctx);
    const body = await req.json();
    const input = updateProfileSchema.parse(body);

    const db = getAdminDb();
    const now = new Date().toISOString();
    const userRef = db.collection(COLLECTIONS.USERS).doc(ctx.uid);
    const prefsRef = userRef.collection("settings").doc("preferences");

    const userUpdate: Record<string, unknown> = { updatedAt: now };
    if (input.name !== undefined) userUpdate.name = input.name;
    if (input.photoURL !== undefined) userUpdate.photoURL = input.photoURL;
    if (input.timezone !== undefined) userUpdate.timezone = input.timezone;
    if (input.locationLabel !== undefined) userUpdate.locationLabel = input.locationLabel;
    if (input.locationLat !== undefined) userUpdate.locationLat = input.locationLat;
    if (input.locationLng !== undefined) userUpdate.locationLng = input.locationLng;
    if (input.locationSource !== undefined) userUpdate.locationSource = input.locationSource;
    if (
      input.locationLabel !== undefined ||
      input.locationLat !== undefined ||
      input.locationLng !== undefined ||
      input.locationSource !== undefined
    ) {
      userUpdate.locationUpdatedAt = now;
    }
    if (input.phoneNumber !== undefined) {
      const normalized = input.phoneNumber
        ? normalizePhoneNumber(input.phoneNumber)
        : null;
      userUpdate.phoneNumber = normalized;
      if (normalized !== profile.phoneNumber) {
        userUpdate.whatsappVerified = false;
      }
    }

    await userRef.set(userUpdate, { merge: true });

    let nextPrefs = preferences;
    if (input.preferences || input.timezone) {
      const prefsUpdate: Record<string, unknown> = {
        ...(input.preferences ?? {}),
        ...(input.timezone && !input.preferences?.timezone
          ? { timezone: input.timezone }
          : {}),
        updatedAt: now,
      };
      // Deduplicate defaultReminderOffsets by offsetMinutes
      if (input.preferences?.defaultReminderOffsets) {
        const seen = new Set<number>();
        prefsUpdate.defaultReminderOffsets =
          input.preferences.defaultReminderOffsets.filter((item) => {
            const min = Math.round(item.offsetMinutes);
            if (seen.has(min)) return false;
            seen.add(min);
            return true;
          });
      }
      await prefsRef.set(prefsUpdate, { merge: true });
      nextPrefs = { ...preferences, ...prefsUpdate } as typeof preferences;
    }

    const updatedProfileSnap = await userRef.get();
    return NextResponse.json({
      profile: {
        ...(updatedProfileSnap.data() as object),
        uid: ctx.uid,
        isAdmin: ctx.isAdmin,
        emailVerified: Boolean(ctx.token.email_verified),
      },
      preferences: nextPrefs,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

async function deleteCollectionByUser(collectionName: string, uid: string) {
  const db = getAdminDb();
  while (true) {
    const snap = await db
      .collection(collectionName)
      .where("userId", "==", uid)
      .limit(200)
      .get();
    if (snap.empty) break;
    const batch = db.batch();
    for (const doc of snap.docs) {
      batch.delete(doc.ref);
    }
    await batch.commit();
    if (snap.size < 200) break;
  }
}

export async function DELETE(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const db = getAdminDb();

    // Cabut koneksi Google OAuth jika ada
    await disconnectGoogleCalendar(ctx.uid).catch(() => {});

    // Hapus semua koleksi milik pengguna
    await Promise.all([
      deleteCollectionByUser(COLLECTIONS.ACTIVITIES, ctx.uid),
      deleteCollectionByUser(COLLECTIONS.CHECKLISTS, ctx.uid),
      deleteCollectionByUser(COLLECTIONS.PROJECTS, ctx.uid),
      deleteCollectionByUser(COLLECTIONS.REMINDERS, ctx.uid),
      deleteCollectionByUser(COLLECTIONS.NOTIFICATION_LOGS, ctx.uid),
      deleteCollectionByUser(COLLECTIONS.PUSH_NOTIFICATION_LOGS, ctx.uid),
      deleteCollectionByUser(COLLECTIONS.USAGE_MONTHLY, ctx.uid),
      deleteCollectionByUser(COLLECTIONS.RATE_LIMITS, ctx.uid),
    ]);

    // Hapus subkoleksi settings, integrations & devices
    const userRef = db.collection(COLLECTIONS.USERS).doc(ctx.uid);
    const [settingsSnap, integrationsSnap, devicesSnap] = await Promise.all([
      userRef.collection("settings").get(),
      userRef.collection("integrations").get(),
      userRef.collection("devices").get(),
    ]);
    const subBatch = db.batch();
    for (const d of settingsSnap.docs) subBatch.delete(d.ref);
    for (const d of integrationsSnap.docs) subBatch.delete(d.ref);
    for (const d of devicesSnap.docs) subBatch.delete(d.ref);
    subBatch.delete(userRef);
    await subBatch.commit();

    // Hapus file storage milik user jika bucket tersedia
    try {
      const bucket = getAdminStorage().bucket();
      await bucket.deleteFiles({ prefix: `users/${ctx.uid}/` });
    } catch {
      // Storage opsional
    }

    // Terakhir, hapus akun dari Firebase Authentication
    await getAdminAuth().deleteUser(ctx.uid);

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
