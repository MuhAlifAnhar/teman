import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import type { DecodedIdToken } from "firebase-admin/auth";
import { ZodError } from "zod";
import {
  COLLECTIONS,
  DEFAULT_QUIET_HOURS,
  DEFAULT_REMINDER_OFFSETS,
  DEFAULT_TIMEZONE,
} from "../constants";
import { AppError, getAdminUids, getSchedulerSecrets } from "../env";
import { getAdminAuth, getAdminDb } from "../firebase/admin";
import { timingSafeEqualString } from "../crypto";
import type { UserPreferences, UserProfile } from "../types";

export interface AuthenticatedContext {
  uid: string;
  token: DecodedIdToken;
  isAdmin: boolean;
}

export async function requireAuth(req: Request): Promise<AuthenticatedContext> {
  const authHeader = req.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    throw new AppError("Autentikasi diperlukan. Silakan login terlebih dahulu.", 401, "UNAUTHORIZED");
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    throw new AppError("Token autentikasi kosong.", 401, "UNAUTHORIZED");
  }
  try {
    const decoded = await getAdminAuth().verifyIdToken(idToken, true);
    const adminUids = getAdminUids();
    const isAdmin = decoded.admin === true || adminUids.has(decoded.uid);
    return {
      uid: decoded.uid,
      token: decoded,
      isAdmin,
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    const message = err instanceof Error ? err.message : "Token tidak valid";
    if (message.includes("revoked")) {
      throw new AppError("Sesi Anda telah berakhir. Silakan login ulang.", 401, "TOKEN_REVOKED");
    }
    throw new AppError("Token autentikasi tidak valid atau kadaluarsa.", 401, "INVALID_TOKEN");
  }
}

export async function requireAdmin(req: Request): Promise<AuthenticatedContext> {
  const ctx = await requireAuth(req);
  if (!ctx.isAdmin) {
    throw new AppError("Akses ditolak. Hanya admin yang dapat mengakses sumber daya ini.", 403, "FORBIDDEN");
  }
  return ctx;
}

export function requireSchedulerAuth(req: Request): void {
  const secrets = getSchedulerSecrets();
  if (secrets.length === 0) {
    throw new AppError(
      "SCHEDULER_SECRET atau CRON_SECRET belum dikonfigurasi di server.",
      503,
      "CONFIG_MISSING"
    );
  }
  const authHeader = req.headers.get("authorization") ?? "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const customHeader = (req.headers.get("x-scheduler-secret") ?? "").trim();
  const candidate = bearer || customHeader;

  if (!candidate) {
    throw new AppError("Secret scheduler diperlukan.", 401, "UNAUTHORIZED");
  }
  const matched = secrets.some((secret) => timingSafeEqualString(candidate, secret));
  if (!matched) {
    throw new AppError("Secret scheduler tidak valid.", 403, "FORBIDDEN");
  }
}

export async function ensureUserDocuments(ctx: AuthenticatedContext): Promise<{
  profile: UserProfile;
  preferences: UserPreferences;
}> {
  const db = getAdminDb();
  const userRef = db.collection(COLLECTIONS.USERS).doc(ctx.uid);
  const prefsRef = userRef.collection("settings").doc("preferences");
  const now = new Date().toISOString();

  const [userSnap, prefsSnap] = await Promise.all([userRef.get(), prefsRef.get()]);

  let profile: UserProfile;
  if (!userSnap.exists) {
    profile = {
      uid: ctx.uid,
      name:
        (typeof ctx.token.name === "string" && ctx.token.name.trim()) ||
        (ctx.token.email ? ctx.token.email.split("@")[0] : "Pengguna TEMAN"),
      email: ctx.token.email ?? "",
      phoneNumber: null,
      photoURL: typeof ctx.token.picture === "string" ? ctx.token.picture : null,
      timezone: DEFAULT_TIMEZONE,
      plan: "free",
      emailVerified: Boolean(ctx.token.email_verified),
      isAdmin: ctx.isAdmin,
      whatsappVerified: false,
      createdAt: now,
      updatedAt: now,
    };
    await userRef.set(profile);
  } else {
    const data = userSnap.data() as UserProfile;
    profile = {
      ...data,
      uid: ctx.uid,
      emailVerified: Boolean(ctx.token.email_verified),
      isAdmin: ctx.isAdmin,
    };
  }

  let preferences: UserPreferences;
  if (!prefsSnap.exists) {
    preferences = {
      timezone: profile.timezone || DEFAULT_TIMEZONE,
      language: "id",
      defaultReminderOffsets: DEFAULT_REMINDER_OFFSETS,
      quietHours: DEFAULT_QUIET_HOURS,
      whatsappEnabled: false,
      emailEnabled: false,
      pushEnabled: false,
      whatsappGroupId: null,
      autoCreateGoogleMeet: false,
      googleCalendarSyncEnabled: false,
      googleCalendarId: "primary",
      conflictStrategy: "newest_wins",
      updatedAt: now,
    };
    await prefsRef.set(preferences);
  } else {
    preferences = prefsSnap.data() as UserPreferences;
  }

  return { profile, preferences };
}

export async function assertOwnership(
  collection: string,
  docId: string,
  uid: string,
  label = "Data"
) {
  const db = getAdminDb();
  const ref = db.collection(collection).doc(docId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new AppError(`${label} tidak ditemukan.`, 404, "NOT_FOUND");
  }
  const data = snap.data() as { userId?: string };
  if (data.userId !== uid) {
    throw new AppError(`Anda tidak memiliki akses ke ${label.toLowerCase()} ini.`, 403, "FORBIDDEN");
  }
  return { ref, snap, data };
}

export function handleApiError(err: unknown) {
  unstable_rethrow(err);
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        error: err.message,
        code: err.code,
        ...(err.details ? { details: err.details } : {}),
      },
      { status: err.status }
    );
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: err.issues[0]?.message || "Input tidak valid.",
        code: "VALIDATION_ERROR",
        details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      },
      { status: 400 }
    );
  }
  const rawMessage = err instanceof Error ? err.message : "Terjadi kesalahan internal pada server.";
  // Jangan bocorkan stack trace atau secret
  console.error("[TEMAN API Error]", rawMessage.slice(0, 300));
  return NextResponse.json(
    {
      error: "Terjadi kesalahan pada server. Silakan coba beberapa saat lagi.",
      code: "INTERNAL_ERROR",
    },
    { status: 500 }
  );
}
