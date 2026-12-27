import { NextResponse } from "next/server";
import { COLLECTIONS, DEFAULT_NOTIFICATION_SETTINGS } from "@/lib/constants";
import {
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { getUserNotificationSettings } from "@/lib/integrations/fcm";
import { updateNotificationSettingsSchema } from "@/lib/validation";
import type { NotificationSettings } from "@/lib/types";

export async function GET(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const { preferences } = await ensureUserDocuments(ctx);
    const db = getAdminDb();
    const snap = await db
      .collection(COLLECTIONS.USERS)
      .doc(ctx.uid)
      .collection("settings")
      .doc("notifications")
      .get();

    const now = new Date().toISOString();
    const merged: NotificationSettings = snap.exists
      ? {
          ...DEFAULT_NOTIFICATION_SETTINGS,
          ...(snap.data() as Partial<NotificationSettings>),
          updatedAt: (snap.data() as NotificationSettings).updatedAt || now,
        }
      : {
          ...DEFAULT_NOTIFICATION_SETTINGS,
          pushEnabled: Boolean(preferences.pushEnabled),
          whatsappEnabled: Boolean(preferences.whatsappEnabled),
          quietHoursEnabled: preferences.quietHours?.enabled ?? false,
          quietHoursStart: preferences.quietHours?.start ?? "22:00",
          quietHoursEnd: preferences.quietHours?.end ?? "06:00",
          updatedAt: now,
        };

    return NextResponse.json({ settings: merged });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const { preferences } = await ensureUserDocuments(ctx);
    const body = await req.json();
    const input = updateNotificationSettingsSchema.parse(body);

    const db = getAdminDb();
    const userRef = db.collection(COLLECTIONS.USERS).doc(ctx.uid);
    const notifRef = userRef.collection("settings").doc("notifications");
    const prefsRef = userRef.collection("settings").doc("preferences");
    const current = await getUserNotificationSettings(ctx.uid);
    const now = new Date().toISOString();

    const nextSettings: NotificationSettings = {
      ...current,
      ...input,
      updatedAt: now,
    };

    await notifRef.set(nextSettings, { merge: true });

    // Sinkronkan ke settings/preferences agar Reminder Engine & WhatsApp Settings tetap konsisten
    const prefsSync: Record<string, unknown> = { updatedAt: now };
    if (input.pushEnabled !== undefined) prefsSync.pushEnabled = input.pushEnabled;
    if (input.whatsappEnabled !== undefined)
      prefsSync.whatsappEnabled = input.whatsappEnabled;
    if (
      input.quietHoursEnabled !== undefined ||
      input.quietHoursStart !== undefined ||
      input.quietHoursEnd !== undefined
    ) {
      prefsSync.quietHours = {
        enabled: nextSettings.quietHoursEnabled,
        start: nextSettings.quietHoursStart,
        end: nextSettings.quietHoursEnd,
        behavior: preferences.quietHours?.behavior ?? "defer",
      };
    }
    await prefsRef.set(prefsSync, { merge: true });

    return NextResponse.json({ settings: nextSettings });
  } catch (err) {
    return handleApiError(err);
  }
}
