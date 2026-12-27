import { NextResponse } from "next/server";
import { getAiProvider } from "@/lib/ai";
import {
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { safeTimeZone } from "@/lib/datetime";
import { checkAndIncrementUsage, enforceRateLimit } from "@/lib/usage";
import { aiParseActivitySchema } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    const ctx = await requireAuth(req);
    await enforceRateLimit(ctx.uid, "ai_req", 10, 60);
    const { profile, preferences } = await ensureUserDocuments(ctx);
    const body = await req.json();
    const input = aiParseActivitySchema.parse(body);

    await checkAndIncrementUsage(ctx.uid, profile.plan, "aiRequestsCount", 1);

    const timezone = safeTimeZone(
      input.timezone || preferences.timezone || profile.timezone
    );
    const draft = await getAiProvider().parseActivity({
      prompt: input.prompt,
      timezone,
      nowIso: new Date().toISOString(),
    });

    return NextResponse.json({
      draft,
      provider: getAiProvider().name,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
