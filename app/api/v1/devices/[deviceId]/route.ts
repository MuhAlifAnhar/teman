import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import { handleApiError, requireAuth } from "@/lib/auth/server";
import { AppError } from "@/lib/env";
import { getAdminDb } from "@/lib/firebase/admin";
import { maskTokenPreview } from "@/lib/integrations/fcm";
import { updateDeviceSchema } from "@/lib/validation";
import type { UserDevice } from "@/lib/types";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ deviceId: string }> }
) {
  try {
    const ctx = await requireAuth(req);
    const { deviceId } = await params;
    const body = await req.json();
    const input = updateDeviceSchema.parse(body);

    const db = getAdminDb();
    const ref = db
      .collection(COLLECTIONS.USERS)
      .doc(ctx.uid)
      .collection("devices")
      .doc(deviceId);
    const snap = await ref.get();
    if (!snap.exists) {
      throw new AppError("Perangkat tidak ditemukan.", 404, "NOT_FOUND");
    }

    const existing = snap.data() as UserDevice;
    const now = new Date().toISOString();
    const updates: Partial<UserDevice> = {
      updatedAt: now,
      lastSeenAt: now,
    };
    if (input.deviceName !== undefined) updates.deviceName = input.deviceName;
    if (input.isActive !== undefined) updates.isActive = input.isActive;
    if (input.notificationPermission !== undefined) {
      updates.notificationPermission = input.notificationPermission;
    }

    await ref.update(updates);
    const merged = { ...existing, ...updates };
    return NextResponse.json({
      device: {
        deviceId: merged.deviceId,
        tokenPreview: maskTokenPreview(merged.fcmToken),
        platform: merged.platform,
        browser: merged.browser,
        deviceName: merged.deviceName,
        isActive: merged.isActive,
        notificationPermission: merged.notificationPermission,
        createdAt: merged.createdAt,
        lastSeenAt: merged.lastSeenAt,
        updatedAt: merged.updatedAt,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ deviceId: string }> }
) {
  try {
    const ctx = await requireAuth(req);
    const { deviceId } = await params;
    const db = getAdminDb();
    const ref = db
      .collection(COLLECTIONS.USERS)
      .doc(ctx.uid)
      .collection("devices")
      .doc(deviceId);
    const snap = await ref.get();
    if (!snap.exists) {
      throw new AppError("Perangkat tidak ditemukan.", 404, "NOT_FOUND");
    }
    await ref.delete();
    return NextResponse.json({ deleted: true, deviceId });
  } catch (err) {
    return handleApiError(err);
  }
}
