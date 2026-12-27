import { NextResponse } from "next/server";
import { handleApiError, requireAuth } from "@/lib/auth/server";
import { buildGoogleOAuthUrl } from "@/lib/integrations/google-calendar";

export async function GET(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const authUrl = buildGoogleOAuthUrl(ctx.uid);
    return NextResponse.json({ authUrl });
  } catch (err) {
    return handleApiError(err);
  }
}
