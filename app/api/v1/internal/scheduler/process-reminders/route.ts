import { NextResponse } from "next/server";
import { handleApiError, requireSchedulerAuth } from "@/lib/auth/server";
import { processDueReminders } from "@/lib/reminders/engine";

async function runScheduler(req: Request) {
  try {
    requireSchedulerAuth(req);
    const { searchParams } = new URL(req.url);
    const maxTotal = Number(searchParams.get("limit") ?? 50);
    const result = await processDueReminders({ maxTotal });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

// POST: pemanggilan internal terjadwal / eksternal dengan x-scheduler-secret atau Authorization: Bearer
export async function POST(req: Request) {
  return runScheduler(req);
}

// GET: kompatibel dengan Vercel Cron Jobs (Authorization: Bearer <CRON_SECRET>)
export async function GET(req: Request) {
  return runScheduler(req);
}
