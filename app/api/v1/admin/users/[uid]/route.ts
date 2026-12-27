import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import { handleApiError, requireAdmin } from "@/lib/auth/server";
import { AppError } from "@/lib/env";
import { getAdminDb } from "@/lib/firebase/admin";
import { adminUpdateUserSchema } from "@/lib/validation";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ uid: string }> }
) {
  try {
    await requireAdmin(req);
    const { uid } = await params;
    const body = await req.json();
    const input = adminUpdateUserSchema.parse(body);

    const db = getAdminDb();
    const ref = db.collection(COLLECTIONS.USERS).doc(uid);
    const snap = await ref.get();
    if (!snap.exists) {
      throw new AppError("Pengguna tidak ditemukan.", 404, "NOT_FOUND");
    }

    const now = new Date().toISOString();
    await ref.update({
      plan: input.plan,
      updatedAt: now,
    });

    return NextResponse.json({ uid, plan: input.plan, updatedAt: now });
  } catch (err) {
    return handleApiError(err);
  }
}
