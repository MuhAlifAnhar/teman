import { NextResponse } from "next/server";
import { getAiProvider } from "@/lib/ai";
import {
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { checkAndIncrementUsage, enforceRateLimit } from "@/lib/usage";
import { aiGenerateChecklistSchema } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    const ctx = await requireAuth(req);
    await enforceRateLimit(ctx.uid, "ai_req", 10, 60);
    const { profile } = await ensureUserDocuments(ctx);
    const body = await req.json();
    const input = aiGenerateChecklistSchema.parse(body);

    await checkAndIncrementUsage(ctx.uid, profile.plan, "aiRequestsCount", 1);

    const items = await getAiProvider().generateChecklist({
      title: input.title,
      category: input.category,
      description: input.description,
    });

    return NextResponse.json({
      items,
      provider: getAiProvider().name,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
