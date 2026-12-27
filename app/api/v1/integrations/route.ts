import { NextResponse } from "next/server";
import {
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { getActiveAiProviderName, getSystemEnvStatus } from "@/lib/env";
import { getGoogleIntegrationMeta } from "@/lib/integrations/google-calendar";
import type { IntegrationSummary } from "@/lib/types";

export async function GET(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const { profile, preferences } = await ensureUserDocuments(ctx);
    const envStatus = getSystemEnvStatus();
    const googleMeta = await getGoogleIntegrationMeta(ctx.uid).catch(() => null);

    const summary: IntegrationSummary = {
      whatsapp: {
        configuredOnServer: envStatus.whatsappApi,
        connected: Boolean(profile.phoneNumber),
        phoneNumber: profile.phoneNumber ?? null,
        verified: Boolean(profile.whatsappVerified),
        groupId: preferences.whatsappGroupId ?? null,
        enabled: Boolean(preferences.whatsappEnabled),
        inboundWebhookSupported: false,
      },
      googleCalendar: {
        configuredOnServer: envStatus.googleCalendarOAuth && envStatus.tokenEncryptionKey,
        connected: Boolean(googleMeta?.connected),
        email: googleMeta?.email ?? null,
        calendarId: googleMeta?.calendarId ?? preferences.googleCalendarId ?? "primary",
        lastSyncedAt: googleMeta?.lastSyncedAt ?? null,
        syncEnabled: Boolean(preferences.googleCalendarSyncEnabled),
        autoCreateGoogleMeet: Boolean(preferences.autoCreateGoogleMeet),
        conflictStrategy: preferences.conflictStrategy ?? "newest_wins",
      },
      ai: {
        configuredOnServer:
          getActiveAiProviderName() === "gemini"
            ? envStatus.geminiAi
            : envStatus.huggingFaceAi,
        modelId:
          getActiveAiProviderName() === "gemini"
            ? envStatus.geminiAi
              ? (process.env.GEMINI_MODEL_ID ?? "gemini-2.5-flash")
              : null
            : envStatus.huggingFaceAi
              ? (process.env.HUGGINGFACE_MODEL_ID ?? null)
              : null,
      },
    };

    return NextResponse.json(summary);
  } catch (err) {
    return handleApiError(err);
  }
}
