import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import {
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { maskTokenPreview } from "@/lib/integrations/fcm";
import { registerDeviceSchema } from "@/lib/validation";
import type { UserDevice, UserDevicePublic } from "@/lib/types";

function toPublicDevice(d: UserDevice): UserDevicePublic {
  return {
    deviceId: d.deviceId,
    tokenPreview: maskTokenPreview(d.fcmToken),
    platform: d.platform,
    browser: d.browser,
    deviceName: d.deviceName,
    isActive: d.isActive,
    notificationPermission: d.notificationPermission,
    createdAt: d.createdAt,
    lastSeenAt: d.lastSeenAt,
    updatedAt: d.updatedAt,
  };
}

export async function GET(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const db = getAdminDb();
    const snap = await db
      .collection(COLLECTIONS.USERS)
      .doc(ctx.uid)
      .collection("devices")
      .get();

    const items = snap.docs
      .map((d) => toPublicDevice(d.data() as UserDevice))
      .sort(
        (a, b) =>
          new Date(b.lastSeenAt || b.updatedAt).getTime() -
          new Date(a.lastSeenAt || a.updatedAt).getTime()
      );

    return NextResponse.json({ items });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireAuth(req);
    await ensureUserDocuments(ctx);
    const body = await req.json();
    const input = registerDeviceSchema.parse(body);

    const db = getAdminDb();
    const devicesRef = db
      .collection(COLLECTIONS.USERS)
      .doc(ctx.uid)
      .collection("devices");

    const now = new Date().toISOString();

    // Bersihkan duplikat token yang mungkin terdaftar dengan deviceId berbeda di akun yang sama
    const sameTokenSnap = await devicesRef
      .where("fcmToken", "==", input.fcmToken)
      .get();
    const batch = db.batch();
    for (const d of sameTokenSnap.docs) {
      if (d.id !== input.deviceId) {
        batch.delete(d.ref);
      }
    }

    const docRef = devicesRef.doc(input.deviceId);
    const existingSnap = await docRef.get();
    const createdAt = existingSnap.exists
      ? ((existingSnap.data() as UserDevice).createdAt ?? now)
      : now;

    const record: UserDevice = {
      deviceId: input.deviceId,
      fcmToken: input.fcmToken,
      platform: input.platform,
      browser: input.browser,
      deviceName: input.deviceName,
      isActive: input.notificationPermission === "granted",
      notificationPermission: input.notificationPermission,
      createdAt,
      lastSeenAt: now,
      updatedAt: now,
    };

    batch.set(docRef, record);
    await batch.commit();

    return NextResponse.json(
      { device: toPublicDevice(record) },
      { status: existingSnap.exists ? 200 : 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
