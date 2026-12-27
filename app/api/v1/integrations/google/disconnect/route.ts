import { NextResponse } from "next/server";
import { handleApiError, requireAuth } from "@/lib/auth/server";
import { disconnectGoogleCalendar } from "@/lib/integrations/google-calendar";

export async function DELETE(req: Request) {
  try {
    const ctx = await requireAuth(req);
    await disconnectGoogleCalendar(ctx.uid);
    return NextResponse.json({ disconnected: true });
  } catch (err) {
    return handleApiError(err);
  }
}
