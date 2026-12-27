import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import {
  assertOwnership,
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { AppError } from "@/lib/env";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  buildReminderWhatsAppMessage,
  sendWhatsAppGroupMessage,
  sendWhatsAppMessage,
} from "@/lib/integrations/whatsapp";
import { checkAndIncrementUsage, enforceRateLimit } from "@/lib/usage";
import { maskPhoneNumber, normalizePhoneNumber } from "@/lib/utils";
import type { Activity, ChecklistItem } from "@/lib/types";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuth(req);
    await enforceRateLimit(ctx.uid, "wa_test_reminder", 5, 60);
    const { id } = await params;
    const { profile, preferences } = await ensureUserDocuments(ctx);
    const { data } = await assertOwnership(
      COLLECTIONS.ACTIVITIES,
      id,
      ctx.uid,
      "Aktivitas"
    );

    const body = (await req.json().catch(() => ({}))) as {
      phoneNumber?: string;
      targetType?: "personal" | "group";
    };

    const useGroup =
      body.targetType === "group" && Boolean(preferences.whatsappGroupId);
    const targetPhone = body.phoneNumber
      ? normalizePhoneNumber(body.phoneNumber)
      : profile.phoneNumber;

    if (!useGroup && !targetPhone) {
      throw new AppError(
        "Nomor WhatsApp belum terhubung. Silakan hubungkan nomor Anda di Pengaturan → WhatsApp.",
        400,
        "PHONE_REQUIRED"
      );
    }

    await checkAndIncrementUsage(ctx.uid, profile.plan, "whatsappSentCount", 1);

    const activity = { ...(data as Activity), id };
    const db = getAdminDb();
    const clSnap = await db
      .collection(COLLECTIONS.CHECKLISTS)
      .where("userId", "==", ctx.uid)
      .where("activityId", "==", id)
      .get();
    const checklists = clSnap.docs.map(
      (d) => ({ ...(d.data() as ChecklistItem), id: d.id })
    );
    const timeZone =
      activity.timezone ||
      preferences.timezone ||
      profile.timezone ||
      "Asia/Makassar";

    const message = buildReminderWhatsAppMessage({
      activity,
      checklists,
      reminderLabel: "Uji Pengingat",
      timeZone,
      userName: profile.name,
    });

    const recipientMasked = useGroup
      ? "GROUP"
      : maskPhoneNumber(targetPhone!);

    const result = useGroup
      ? await sendWhatsAppGroupMessage(preferences.whatsappGroupId!, message)
      : await sendWhatsAppMessage(targetPhone!, message);

    const now = new Date().toISOString();
    const logRef = db.collection(COLLECTIONS.NOTIFICATION_LOGS).doc();
    await logRef.set({
      id: logRef.id,
      userId: ctx.uid,
      activityId: activity.id,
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
          error: result.errorMessage || "Gagal mengirim uji pengingat WhatsApp.",
          providerResponse: result.rawResponse,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      recipientMasked,
      messagePreview: message,
      sentAt: now,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
