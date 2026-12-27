import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import { handleApiError, requireAdmin } from "@/lib/auth/server";
import { getCurrentMonthKey } from "@/lib/datetime";
import { getAdminDb } from "@/lib/firebase/admin";
import type { MonthlyUsage, UserProfile } from "@/lib/types";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const db = getAdminDb();
    const month = getCurrentMonthKey();

    const [usersSnap, usageSnap] = await Promise.all([
      db.collection(COLLECTIONS.USERS).orderBy("createdAt", "desc").limit(200).get(),
      db.collection(COLLECTIONS.USAGE_MONTHLY).where("month", "==", month).limit(500).get(),
    ]);

    const usageMap = new Map<string, MonthlyUsage>();
    for (const d of usageSnap.docs) {
      const u = d.data() as MonthlyUsage;
      usageMap.set(u.userId, u);
    }

    const items = usersSnap.docs.map((d) => {
      const u = d.data() as UserProfile;
      const usage = usageMap.get(d.id);
      return {
        uid: d.id,
        name: u.name,
        email: u.email,
        plan: u.plan || "free",
        timezone: u.timezone,
        whatsappConnected: Boolean(u.phoneNumber),
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
        usage: {
          activitiesCount: usage?.activitiesCount ?? 0,
          whatsappSentCount: usage?.whatsappSentCount ?? 0,
          aiRequestsCount: usage?.aiRequestsCount ?? 0,
          googleSyncCount: usage?.googleSyncCount ?? 0,
        },
      };
    });

    return NextResponse.json({ items, month });
  } catch (err) {
    return handleApiError(err);
  }
}
