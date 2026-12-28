import { NextResponse } from "next/server";
import { autoCompletePastForUser } from "@/lib/activities/auto-complete";
import { COLLECTIONS } from "@/lib/constants";
import {
  assertOwnership,
  handleApiError,
  requireAuth,
} from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { updateProjectSchema } from "@/lib/validation";
import type { Activity, Project } from "@/lib/types";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuth(req);
    const { id } = await params;
    const { data } = await assertOwnership(
      COLLECTIONS.PROJECTS,
      id,
      ctx.uid,
      "Proyek"
    );
    const db = getAdminDb();
    const actSnap = await db
      .collection(COLLECTIONS.ACTIVITIES)
      .where("userId", "==", ctx.uid)
      .where("projectId", "==", id)
      .get();

    const activities = actSnap.docs
      .map((d) => ({ ...(d.data() as Activity), id: d.id }))
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

    await autoCompletePastForUser(ctx.uid, { activities });

    return NextResponse.json({
      project: { ...(data as Project), id },
      activities,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuth(req);
    const { id } = await params;
    const { ref, data } = await assertOwnership(
      COLLECTIONS.PROJECTS,
      id,
      ctx.uid,
      "Proyek"
    );
    const body = await req.json();
    const input = updateProjectSchema.parse(body);

    const updates: Partial<Project> = {
      updatedAt: new Date().toISOString(),
    };
    if (input.title !== undefined) updates.title = input.title;
    if (input.description !== undefined) updates.description = input.description;
    if (input.clientName !== undefined) updates.clientName = input.clientName;
    if (input.deadline !== undefined)
      updates.deadline = input.deadline ? new Date(input.deadline).toISOString() : null;
    if (input.priority !== undefined) updates.priority = input.priority;
    if (input.progress !== undefined) updates.progress = input.progress;
    if (input.status !== undefined) updates.status = input.status;

    await ref.update(updates);
    return NextResponse.json({
      project: { ...(data as Project), ...updates, id },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuth(req);
    const { id } = await params;
    const { ref } = await assertOwnership(
      COLLECTIONS.PROJECTS,
      id,
      ctx.uid,
      "Proyek"
    );
    const db = getAdminDb();

    // Lepaskan relasi projectId pada aktivitas terkait tanpa menghapus aktivitas
    const actSnap = await db
      .collection(COLLECTIONS.ACTIVITIES)
      .where("userId", "==", ctx.uid)
      .where("projectId", "==", id)
      .get();

    const batch = db.batch();
    for (const d of actSnap.docs) {
      batch.update(d.ref, { projectId: null, updatedAt: new Date().toISOString() });
    }
    batch.delete(ref);
    await batch.commit();

    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    return handleApiError(err);
  }
}
