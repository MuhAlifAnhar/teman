import { NextResponse } from "next/server";
import { GeminiAiProvider } from "@/lib/ai/gemini";
import { handleApiError, requireAuth } from "@/lib/auth/server";
import { enforceRateLimit } from "@/lib/usage";
import { aiHelpChatSchema } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    const ctx = await requireAuth(req);
    await enforceRateLimit(ctx.uid, "ai_help_chat", 20, 60);
    const body = await req.json();
    const input = aiHelpChatSchema.parse(body);

    const provider = new GeminiAiProvider();
    const result = await provider.answerAppHelp({
      message: input.message,
      currentPath: input.currentPath,
      history: input.history,
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
