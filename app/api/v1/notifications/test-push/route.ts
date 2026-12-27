import { NextResponse } from "next/server";
import {
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { formatIndonesianTime } from "@/lib/datetime";
import { sendPushToUserDevices } from "@/lib/integrations/fcm";
import { enforceRateLimit } from "@/lib/usage";
import { testPushSchema } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    const ctx = await requireAuth(req);
    await enforceRateLimit(ctx.uid, "push_test", 10, 60);
    const { profile, preferences } = await ensureUserDocuments(ctx);
    const body = await req.json().catch(() => ({}));
    const input = testPushSchema.parse(body);

    const tz = preferences.timezone || profile.timezone || "Asia/Makassar";
    const result = await sendPushToUserDevices({
      userId: ctx.uid,
      title: input.title || "TEMAN — Notifikasi Uji",
      body:
        input.body ||
        `Halo ${profile.name}! Push notification FCM berhasil aktif pada ${formatIndonesianTime(new Date(), tz)}.`,
      url: input.url || "/settings/notifications",
      category: "system_notification",
      tag: `teman-test-${Date.now()}`,
      targetDeviceId: input.deviceId,
      bypassPreferences: true,
    });

    if (result.totalDevices === 0) {
      return NextResponse.json(
        {
          error:
            "Belum ada perangkat aktif yang terdaftar untuk push notification. Aktifkan notifikasi pada perangkat ini terlebih dahulu.",
          code: "NO_ACTIVE_DEVICE",
          result,
        },
        { status: 400 }
      );
    }

    if (result.sentCount === 0) {
      return NextResponse.json(
        {
          error:
            "Pengiriman push notification gagal pada seluruh perangkat aktif. Periksa log push atau daftarkan ulang perangkat.",
          code: "PUSH_SEND_FAILED",
          result,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true, result });
  } catch (err) {
    return handleApiError(err);
  }
}
