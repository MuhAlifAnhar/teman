import { NextResponse } from "next/server";
import { autoCompletePastForUser } from "@/lib/activities/auto-complete";
import { COLLECTIONS } from "@/lib/constants";
import { handleApiError, requireAuth } from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { createProjectSchema } from "@/lib/validation";
import type { Activity, Project } from "@/lib/types";

export async function GET(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const db = getAdminDb();

    const [projSnap, actSnap] = await Promise.all([
      db
        .collection(COLLECTIONS.PROJECTS)
        .where("userId", "==", ctx.uid)
        .limit(100)
        .get(),
      db
        .collection(COLLECTIONS.ACTIVITIES)
        .where("userId", "==", ctx.uid)
        .limit(400)
        .get(),
    ]);

    const allActivities = actSnap.docs.map(
      (d) => ({ ...(d.data() as Activity), id: d.id })
    );
    await autoCompletePastForUser(ctx.uid, { activities: allActivities });

    const countsByProject = new Map<string, { total: number; completed: number }>();
    for (const a of allActivities) {
      if (!a.projectId) continue;
      const prev = countsByProject.get(a.projectId) ?? { total: 0, completed: 0 };
      prev.total += 1;
      if (a.status === "completed") prev.completed += 1;
      countsByProject.set(a.projectId, prev);
    }

    const items = projSnap.docs
      .map((d) => {
        const p = { ...(d.data() as Project), id: d.id };
        const counts = countsByProject.get(d.id) ?? { total: 0, completed: 0 };
        return {
          ...p,
          activityCount: counts.total,
          completedActivityCount: counts.completed,
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return NextResponse.json({ items });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const body = await req.json();
    const input = createProjectSchema.parse(body);

    const db = getAdminDb();
    const ref = db.collection(COLLECTIONS.PROJECTS).doc();
    const now = new Date().toISOString();

    const project: Project = {
      id: ref.id,
      userId: ctx.uid,
      title: input.title,
      description: input.description,
      clientName: input.clientName ?? null,
      deadline: input.deadline ? new Date(input.deadline).toISOString() : null,
      priority: input.priority,
      progress: input.progress,
      status: input.status,
      activityCount: 0,
      completedActivityCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    await ref.set(project);
    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
