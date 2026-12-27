import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import {
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { checkWhatsAppNumber } from "@/lib/integrations/whatsapp";
import { normalizePhoneNumber } from "@/lib/utils";
import { whatsappConnectSchema } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    const ctx = await requireAuth(req);
    await ensureUserDocuments(ctx);
    const body = await req.json();
    const input = whatsappConnectSchema.parse(body);

    const normalized = normalizePhoneNumber(input.phoneNumber);
    let verified = false;
    let checkResult: Record<string, unknown> | null = null;
    let checkWarning: string | null = null;

    if (input.verifyWithApi) {
      const apiRes = await checkWhatsAppNumber(normalized);
      checkResult = apiRes.rawResponse;
      verified = apiRes.ok;
      if (!apiRes.ok) {
        checkWarning =
          apiRes.errorMessage ||
          "Nomor belum terverifikasi oleh server ApiWa. Pastikan nomor aktif di WhatsApp.";
      }
    }

    const db = getAdminDb();
    const now = new Date().toISOString();
    const userRef = db.collection(COLLECTIONS.USERS).doc(ctx.uid);
    const prefsRef = userRef.collection("settings").doc("preferences");

    await Promise.all([
      userRef.set(
        {
          phoneNumber: normalized,
          whatsappVerified: verified,
          updatedAt: now,
        },
        { merge: true }
      ),
      prefsRef.set(
        {
          whatsappEnabled: input.enabled,
          whatsappGroupId: input.groupId ?? null,
          updatedAt: now,
        },
        { merge: true }
      ),
    ]);

    return NextResponse.json({
      connected: true,
      phoneNumber: normalized,
      verified,
      enabled: input.enabled,
      groupId: input.groupId ?? null,
      checkResult,
      checkWarning,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
