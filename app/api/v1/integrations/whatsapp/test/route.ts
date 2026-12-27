import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import {
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { AppError } from "@/lib/env";
import { formatIndonesianDateTime } from "@/lib/datetime";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  sendWhatsAppGroupMedia,
  sendWhatsAppGroupMessage,
  sendWhatsAppMedia,
  sendWhatsAppMessage,
} from "@/lib/integrations/whatsapp";
import { checkAndIncrementUsage, enforceRateLimit } from "@/lib/usage";
import { maskPhoneNumber, normalizePhoneNumber } from "@/lib/utils";
import { whatsappTestSchema } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    const ctx = await requireAuth(req);
    await enforceRateLimit(ctx.uid, "wa_test", 6, 60);
    const { profile, preferences } = await ensureUserDocuments(ctx);
    const body = await req.json();
    const input = whatsappTestSchema.parse(body);

    await checkAndIncrementUsage(ctx.uid, profile.plan, "whatsappSentCount", 1);

    const tz = preferences.timezone || profile.timezone || "Asia/Makassar";
    const defaultMessage =
      `Halo ${profile.name}! Ini adalah pesan uji dari TEMAN.\n\n` +
      `✅ Integrasi WhatsApp ApiWa berhasil terhubung.\n` +
      `🕒 Waktu kirim: ${formatIndonesianDateTime(new Date(), tz)}`;
    const message = input.message?.trim() || defaultMessage;

    const targetGroup = input.groupId?.trim();
    const targetPhone = input.phoneNumber
      ? normalizePhoneNumber(input.phoneNumber)
      : profile.phoneNumber;

    let result;
    let recipientMasked = "-";

    if (targetGroup) {
      recipientMasked = "GROUP";
      result = input.mediaUrl
        ? await sendWhatsAppGroupMedia(targetGroup, message, input.mediaUrl)
        : await sendWhatsAppGroupMessage(targetGroup, message);
    } else if (targetPhone) {
      recipientMasked = maskPhoneNumber(targetPhone);
      result = input.mediaUrl
        ? await sendWhatsAppMedia(targetPhone, message, input.mediaUrl)
        : await sendWhatsAppMessage(targetPhone, message);
    } else {
      throw new AppError(
        "Masukkan nomor WhatsApp atau simpan nomor di pengaturan terlebih dahulu.",
        400,
        "PHONE_REQUIRED"
      );
    }

    const db = getAdminDb();
    const logRef = db.collection(COLLECTIONS.NOTIFICATION_LOGS).doc();
    const now = new Date().toISOString();
    await logRef.set({
      id: logRef.id,
      userId: ctx.uid,
      activityId: null,
      reminderId: null,
      channel: "whatsapp",
      recipientMasked,
      message,
      status: result.ok ? "sent" : "failed",
      providerResponse: result.rawResponse,
      sentAt: now,
      errorMessage: result.errorMessage ?? null,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: result.errorMessage || "Gagal mengirim pesan uji WhatsApp.",
          providerResponse: result.rawResponse,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      recipientMasked,
      providerResponse: result.rawResponse,
      sentAt: now,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
