import { NextResponse } from "next/server";
import { getAiProvider } from "@/lib/ai";
import { COLLECTIONS } from "@/lib/constants";
import {
  assertOwnership,
  ensureUserDocuments,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { AppError } from "@/lib/env";
import { formatIndonesianDateTime } from "@/lib/datetime";
import { getAdminDb } from "@/lib/firebase/admin";
import { checkAndIncrementUsage, enforceRateLimit } from "@/lib/usage";
import { aiPrepPlanSchema } from "@/lib/validation";
import type { Activity, ChecklistItem } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const ctx = await requireAuth(req);
    await enforceRateLimit(ctx.uid, "ai_req", 10, 60);
    const { profile, preferences } = await ensureUserDocuments(ctx);
    const body = await req.json();
    const input = aiPrepPlanSchema.parse(body);

    const tz = preferences.timezone || profile.timezone || "Asia/Makassar";

    let title = input.title;
    let category = input.category;
    let description = input.description;
    let startAtLocal = input.startAt
      ? formatIndonesianDateTime(input.startAt, tz)
      : undefined;
    let existingChecklists: ChecklistItem[] = [];

    if (input.activityId) {
      const { data } = await assertOwnership(
        COLLECTIONS.ACTIVITIES,
        input.activityId,
        ctx.uid,
        "Aktivitas"
      );
      const act = data as Activity;
      title = act.title;
      category = act.category;
      description = act.description;
      startAtLocal = formatIndonesianDateTime(act.startAt, tz);
      const clSnap = await getAdminDb()
        .collection(COLLECTIONS.CHECKLISTS)
        .where("userId", "==", ctx.uid)
        .where("activityId", "==", input.activityId)
        .get();
      existingChecklists = clSnap.docs.map(
        (d) => ({ ...(d.data() as ChecklistItem), id: d.id })
      );
    }

    if (!title) {
      throw new AppError(
        "Pilih aktivitas atau masukkan judul kegiatan.",
        400,
        "VALIDATION_ERROR"
      );
    }

    await checkAndIncrementUsage(ctx.uid, profile.plan, "aiRequestsCount", 1);

    const plan = await getAiProvider().generatePreparationPlan({
      title,
      category,
      description,
      startAtLocal,
      existingChecklists,
      timezone: tz,
    });

    return NextResponse.json({
      plan,
      provider: getAiProvider().name,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
