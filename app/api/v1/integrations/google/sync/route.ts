import { NextResponse } from "next/server";
import {
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { syncGoogleCalendarTwoWay } from "@/lib/integrations/google-calendar";
import { checkAndIncrementUsage, enforceRateLimit } from "@/lib/usage";
import { googleSyncSchema } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    const ctx = await requireAuth(req);
    await enforceRateLimit(ctx.uid, "google_sync", 10, 60);
    const { profile, preferences } = await ensureUserDocuments(ctx);
    const body = await req.json().catch(() => ({}));
    const input = googleSyncSchema.parse(body);

    await checkAndIncrementUsage(ctx.uid, profile.plan, "googleSyncCount", 1);

    const summary = await syncGoogleCalendarTwoWay({
      uid: ctx.uid,
      preferences,
      calendarId: input.calendarId,
      direction: input.direction,
      daysAhead: input.daysAhead,
      daysBack: input.daysBack,
      createMeetForNew: input.createMeetForNew,
    });

    return NextResponse.json(summary);
  } catch (err) {
    return handleApiError(err);
  }
}
