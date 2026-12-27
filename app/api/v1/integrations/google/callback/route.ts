import { NextResponse } from "next/server";
import { getGoogleOAuthEnv } from "@/lib/env";
import { handleGoogleOAuthCallback } from "@/lib/integrations/google-calendar";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");

  let baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  try {
    baseUrl = getGoogleOAuthEnv().appUrl;
  } catch {
    // fallback ke env publik
  }

  const redirectBase = `${baseUrl.replace(/\/+$/, "")}/settings/google-calendar`;

  if (error) {
    return NextResponse.redirect(
      `${redirectBase}?error=${encodeURIComponent("Otorisasi Google dibatalkan.")}`
    );
  }

  if (!code || !state) {
    return NextResponse.redirect(
      `${redirectBase}?error=${encodeURIComponent("Parameter OAuth tidak lengkap.")}`
    );
  }

  try {
    await handleGoogleOAuthCallback(code, state);
    return NextResponse.redirect(`${redirectBase}?connected=1`);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Gagal menghubungkan Google Calendar.";
    return NextResponse.redirect(
      `${redirectBase}?error=${encodeURIComponent(msg.slice(0, 180))}`
    );
  }
}
