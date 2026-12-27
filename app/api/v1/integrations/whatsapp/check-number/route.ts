import { NextResponse } from "next/server";
import { handleApiError, requireAuth } from "@/lib/auth/server";
import { checkWhatsAppNumber } from "@/lib/integrations/whatsapp";
import { enforceRateLimit } from "@/lib/usage";
import { normalizePhoneNumber } from "@/lib/utils";
import { whatsappCheckSchema } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    const ctx = await requireAuth(req);
    await enforceRateLimit(ctx.uid, "wa_check", 15, 60);
    const body = await req.json();
    const input = whatsappCheckSchema.parse(body);

    const normalized = normalizePhoneNumber(input.phoneNumber);
    const result = await checkWhatsAppNumber(normalized);

    return NextResponse.json({
      phoneNumber: normalized,
      ok: result.ok,
      statusCode: result.statusCode,
      providerResponse: result.rawResponse,
      errorMessage: result.errorMessage ?? null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
