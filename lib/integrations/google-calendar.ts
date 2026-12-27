import crypto from "crypto";
import { COLLECTIONS } from "../constants";
import {
  decryptSecret,
  encryptSecret,
  signOAuthState,
  verifyOAuthState,
} from "../crypto";
import { AppError, getGoogleOAuthEnv } from "../env";
import { getAdminDb } from "../firebase/admin";
import type { Activity, UserPreferences } from "../types";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo";
const GOOGLE_CALENDAR_BASE = "https://www.googleapis.com/calendar/v3";

const SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/userinfo.email",
];

interface StoredGoogleIntegration {
  provider: "google_calendar";
  connected: boolean;
  email: string | null;
  calendarId: string;
  encryptedCredentials: string;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface GoogleTokenPayload {
  access_token: string;
  refresh_token?: string;
  expiry_date: number; // ms epoch
  token_type?: string;
  scope?: string;
}

interface OAuthStatePayload {
  uid: string;
  nonce: string;
  exp: number;
}

export function buildGoogleOAuthUrl(uid: string): string {
  const { clientId, redirectUri } = getGoogleOAuthEnv();
  const state = signOAuthState({
    uid,
    nonce: crypto.randomBytes(16).toString("hex"),
    exp: Date.now() + 10 * 60 * 1000,
  } satisfies OAuthStatePayload);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: SCOPES.join(" "),
    state,
    include_granted_scopes: "true",
  });

  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

export async function handleGoogleOAuthCallback(
  code: string,
  state: string
): Promise<{ uid: string; email: string | null }> {
  const payload = verifyOAuthState<OAuthStatePayload>(state);
  if (!payload.uid || !payload.exp || Date.now() > payload.exp) {
    throw new AppError(
      "Sesi penghubungan Google Calendar telah kedaluwarsa. Silakan ulangi.",
      400,
      "OAUTH_STATE_EXPIRED"
    );
  }

  const { clientId, clientSecret, redirectUri } = getGoogleOAuthEnv();

  const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }).toString(),
  });

  const tokenData = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    token_type?: string;
    scope?: string;
    error_description?: string;
  };

  if (!tokenRes.ok || !tokenData.access_token) {
    throw new AppError(
      tokenData.error_description || "Gagal menukar kode OAuth Google.",
      502,
      "GOOGLE_OAUTH_ERROR"
    );
  }

  // Ambil email akun Google
  let email: string | null = null;
  try {
    const userInfoRes = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (userInfoRes.ok) {
      const ui = (await userInfoRes.json()) as { email?: string };
      email = ui.email ?? null;
    }
  } catch {
    // Opsional
  }

  const db = getAdminDb();
  const integrationRef = db
    .collection(COLLECTIONS.USERS)
    .doc(payload.uid)
    .collection("integrations")
    .doc("google_calendar");

  const existingSnap = await integrationRef.get();
  let previousRefreshToken: string | undefined;
  if (existingSnap.exists) {
    try {
      const old = existingSnap.data() as StoredGoogleIntegration;
      const decrypted = JSON.parse(
        decryptSecret(old.encryptedCredentials)
      ) as GoogleTokenPayload;
      previousRefreshToken = decrypted.refresh_token;
    } catch {
      // Abaikan jika gagal decode token lama
    }
  }

  const tokenPayload: GoogleTokenPayload = {
    access_token: tokenData.access_token,
    refresh_token: tokenData.refresh_token ?? previousRefreshToken,
    expiry_date: Date.now() + (tokenData.expires_in ?? 3600) * 1000,
    token_type: tokenData.token_type,
    scope: tokenData.scope,
  };

  const now = new Date().toISOString();
  const docData: StoredGoogleIntegration = {
    provider: "google_calendar",
    connected: true,
    email,
    calendarId: "primary",
    encryptedCredentials: encryptSecret(JSON.stringify(tokenPayload)),
    lastSyncedAt: existingSnap.exists
      ? ((existingSnap.data() as StoredGoogleIntegration).lastSyncedAt ?? null)
      : null,
    createdAt: existingSnap.exists
      ? ((existingSnap.data() as StoredGoogleIntegration).createdAt ?? now)
      : now,
    updatedAt: now,
  };

  await integrationRef.set(docData);
  await db
    .collection(COLLECTIONS.USERS)
    .doc(payload.uid)
    .collection("settings")
    .doc("preferences")
    .set(
      {
        googleCalendarSyncEnabled: true,
        googleCalendarId: "primary",
        updatedAt: now,
      },
      { merge: true }
    );

  return { uid: payload.uid, email };
}

export async function getGoogleIntegrationMeta(uid: string) {
  const db = getAdminDb();
  const snap = await db
    .collection(COLLECTIONS.USERS)
    .doc(uid)
    .collection("integrations")
    .doc("google_calendar")
    .get();
  if (!snap.exists) return null;
  const data = snap.data() as StoredGoogleIntegration;
  return {
    connected: data.connected,
    email: data.email,
    calendarId: data.calendarId || "primary",
    lastSyncedAt: data.lastSyncedAt,
  };
}

async function getValidAccessToken(uid: string): Promise<{
  accessToken: string;
  calendarId: string;
}> {
  const db = getAdminDb();
  const ref = db
    .collection(COLLECTIONS.USERS)
    .doc(uid)
    .collection("integrations")
    .doc("google_calendar");
  const snap = await ref.get();
  if (!snap.exists) {
    throw new AppError(
      "Akun Google Calendar belum terhubung.",
      400,
      "GOOGLE_NOT_CONNECTED"
    );
  }
  const data = snap.data() as StoredGoogleIntegration;
  if (!data.connected || !data.encryptedCredentials) {
    throw new AppError(
      "Akun Google Calendar belum terhubung.",
      400,
      "GOOGLE_NOT_CONNECTED"
    );
  }

  const creds = JSON.parse(
    decryptSecret(data.encryptedCredentials)
  ) as GoogleTokenPayload;

  if (Date.now() < creds.expiry_date - 120_000 && creds.access_token) {
    return {
      accessToken: creds.access_token,
      calendarId: data.calendarId || "primary",
    };
  }

  if (!creds.refresh_token) {
    throw new AppError(
      "Token Google kedaluwarsa. Silakan hubungkan ulang akun Google Calendar Anda.",
      401,
      "GOOGLE_REAUTH_REQUIRED"
    );
  }

  const { clientId, clientSecret } = getGoogleOAuthEnv();
  const refreshRes = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: creds.refresh_token,
      grant_type: "refresh_token",
    }).toString(),
  });
  const refreshed = (await refreshRes.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
  };
  if (!refreshRes.ok || !refreshed.access_token) {
    throw new AppError(
      "Gagal memperbarui token Google Calendar. Silakan hubungkan ulang.",
      401,
      "GOOGLE_REAUTH_REQUIRED"
    );
  }

  const nextCreds: GoogleTokenPayload = {
    ...creds,
    access_token: refreshed.access_token,
    expiry_date: Date.now() + (refreshed.expires_in ?? 3600) * 1000,
  };

  await ref.update({
    encryptedCredentials: encryptSecret(JSON.stringify(nextCreds)),
    updatedAt: new Date().toISOString(),
  });

  return {
    accessToken: nextCreds.access_token,
    calendarId: data.calendarId || "primary",
  };
}

interface GoogleEvent {
  id: string;
  etag?: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  hangoutLink?: string;
  updated?: string;
  start?: { dateTime?: string; date?: string; timeZone?: string };
  end?: { dateTime?: string; date?: string; timeZone?: string };
  conferenceData?: {
    entryPoints?: Array<{ entryPointType?: string; uri?: string }>;
  };
}

function activityToGoogleEventBody(activity: Activity, createMeet: boolean) {
  const startDate = new Date(activity.startAt);
  const endDate = new Date(activity.endAt || activity.startAt);
  const startDay = startDate.toISOString().slice(0, 10);
  const endDayDate = new Date(endDate.getTime() + 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const body: Record<string, unknown> = {
    summary: activity.title,
    description: [
      activity.description,
      activity.preparationNotes
        ? `\n\nCatatan Persiapan:\n${activity.preparationNotes}`
        : "",
    ]
      .join("")
      .trim(),
    location: activity.location ?? undefined,
    start: activity.allDay
      ? { date: startDay }
      : { dateTime: activity.startAt, timeZone: activity.timezone },
    end: activity.allDay
      ? { date: endDayDate }
      : {
          dateTime:
            endDate.getTime() > startDate.getTime()
              ? activity.endAt
              : new Date(startDate.getTime() + 60 * 60 * 1000).toISOString(),
          timeZone: activity.timezone,
        },
    extendedProperties: {
      private: {
        temanActivityId: activity.id,
        temanUserId: activity.userId,
      },
    },
  };

  if (createMeet && !activity.meetingUrl) {
    body.conferenceData = {
      createRequest: {
        requestId: `teman-${activity.id}-${Date.now()}`,
        conferenceSolutionKey: { type: "hangoutsMeet" },
      },
    };
  }
  return body;
}

export async function exportActivityToGoogleCalendar(
  uid: string,
  activity: Activity,
  options?: { createMeet?: boolean; calendarId?: string }
): Promise<{
  googleCalendarId: string;
  googleEventId: string;
  googleEtag: string | null;
  googleUpdatedAt: string | null;
  meetingUrl: string | null;
}> {
  const { accessToken, calendarId: defaultCalId } = await getValidAccessToken(uid);
  const calendarId = options?.calendarId || activity.googleCalendarId || defaultCalId;
  const createMeet = Boolean(options?.createMeet);
  const body = activityToGoogleEventBody(activity, createMeet);
  const query = createMeet ? "?conferenceDataVersion=1" : "";

  const isUpdate = Boolean(activity.googleEventId);
  const url = isUpdate
    ? `${GOOGLE_CALENDAR_BASE}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(activity.googleEventId!)}${query}`
    : `${GOOGLE_CALENDAR_BASE}/calendars/${encodeURIComponent(calendarId)}/events${query}`;

  const res = await fetch(url, {
    method: isUpdate ? "PATCH" : "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new AppError(
      `Gagal sinkronisasi aktivitas ke Google Calendar (${res.status}): ${errText.slice(0, 180)}`,
      502,
      "GOOGLE_SYNC_ERROR"
    );
  }

  const event = (await res.json()) as GoogleEvent;
  const meetUri =
    event.hangoutLink ||
    event.conferenceData?.entryPoints?.find((e) => e.entryPointType === "video")
      ?.uri ||
    activity.meetingUrl ||
    null;

  return {
    googleCalendarId: calendarId,
    googleEventId: event.id,
    googleEtag: event.etag ?? null,
    googleUpdatedAt: event.updated ?? new Date().toISOString(),
    meetingUrl: meetUri,
  };
}

export async function deleteActivityFromGoogleCalendar(
  uid: string,
  calendarId: string | null | undefined,
  eventId: string | null | undefined
): Promise<void> {
  if (!eventId) return;
  try {
    const { accessToken, calendarId: defaultCalId } = await getValidAccessToken(uid);
    const targetCal = calendarId || defaultCalId;
    await fetch(
      `${GOOGLE_CALENDAR_BASE}/calendars/${encodeURIComponent(targetCal)}/events/${encodeURIComponent(eventId)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
  } catch {
    // Jangan blokir penghapusan aktivitas lokal jika event remote sudah terhapus
  }
}

export async function syncGoogleCalendarTwoWay(params: {
  uid: string;
  preferences: UserPreferences;
  calendarId?: string;
  direction: "both" | "import" | "export";
  daysAhead: number;
  daysBack: number;
  createMeetForNew?: boolean;
}) {
  const { uid, preferences, direction, daysAhead, daysBack } = params;
  const { accessToken, calendarId: defaultCalId } = await getValidAccessToken(uid);
  const calendarId =
    params.calendarId || preferences.googleCalendarId || defaultCalId || "primary";
  const conflictStrategy = preferences.conflictStrategy || "newest_wins";
  const db = getAdminDb();

  const timeMin = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000).toISOString();
  const timeMax = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000).toISOString();

  let imported = 0;
  let updatedFromGoogle = 0;
  let exported = 0;
  let conflicts = 0;

  // Ambil aktivitas lokal dalam rentang waktu
  const timeMinMs = new Date(timeMin).getTime();
  const timeMaxMs = new Date(timeMax).getTime();
  const localSnap = await db
    .collection(COLLECTIONS.ACTIVITIES)
    .where("userId", "==", uid)
    .get();

  const localByGoogleId = new Map<string, Activity>();
  const localActivities: Activity[] = [];
  for (const doc of localSnap.docs) {
    const act = { ...(doc.data() as Activity), id: doc.id };
    const startMs = new Date(act.startAt).getTime();
    if (startMs >= timeMinMs && startMs <= timeMaxMs) {
      localActivities.push(act);
    }
    if (act.googleEventId) {
      localByGoogleId.set(act.googleEventId, act);
    }
  }

  // 1) IMPORT dari Google Calendar
  if (direction === "both" || direction === "import") {
    const listUrl = new URL(
      `${GOOGLE_CALENDAR_BASE}/calendars/${encodeURIComponent(calendarId)}/events`
    );
    listUrl.searchParams.set("singleEvents", "true");
    listUrl.searchParams.set("orderBy", "startTime");
    listUrl.searchParams.set("maxResults", "100");
    listUrl.searchParams.set("timeMin", timeMin);
    listUrl.searchParams.set("timeMax", timeMax);

    const res = await fetch(listUrl.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new AppError(
        `Gagal mengambil event Google Calendar (${res.status}): ${errText.slice(0, 180)}`,
        502,
        "GOOGLE_SYNC_ERROR"
      );
    }
    const payload = (await res.json()) as { items?: GoogleEvent[] };
    const events = payload.items ?? [];

    for (const ev of events) {
      if (!ev.id || ev.status === "cancelled") continue;
      const startIso = ev.start?.dateTime
        ? new Date(ev.start.dateTime).toISOString()
        : ev.start?.date
          ? new Date(`${ev.start.date}T00:00:00.000Z`).toISOString()
          : null;
      const endIso = ev.end?.dateTime
        ? new Date(ev.end.dateTime).toISOString()
        : ev.end?.date
          ? new Date(`${ev.end.date}T00:00:00.000Z`).toISOString()
          : startIso;
      if (!startIso || !endIso) continue;

      const allDay = Boolean(ev.start?.date && !ev.start?.dateTime);
      const meetUrl =
        ev.hangoutLink ||
        ev.conferenceData?.entryPoints?.find((e) => e.entryPointType === "video")
          ?.uri ||
        null;
      const now = new Date().toISOString();
      const existing = localByGoogleId.get(ev.id);

      if (!existing) {
        const ref = db.collection(COLLECTIONS.ACTIVITIES).doc();
        const newAct: Activity = {
          id: ref.id,
          userId: uid,
          title: ev.summary || "(Tanpa judul)",
          category: "meeting",
          description: ev.description || "",
          startAt: startIso,
          endAt: endIso,
          allDay,
          timezone: ev.start?.timeZone || preferences.timezone,
          location: ev.location ?? null,
          meetingUrl: meetUrl,
          priority: "medium",
          status: "planned",
          recurrence: { frequency: "none" },
          preparationNotes: "",
          projectId: null,
          sessions: [],
          attachments: [],
          googleCalendarId: calendarId,
          googleEventId: ev.id,
          googleEtag: ev.etag ?? null,
          googleUpdatedAt: ev.updated ?? now,
          syncStatus: "synced",
          lastSyncedAt: now,
          lastModifiedSource: "google",
          checklistTotal: 0,
          checklistCompleted: 0,
          createdAt: now,
          updatedAt: now,
        };
        await ref.set(newAct);
        localByGoogleId.set(ev.id, newAct);
        imported += 1;
      } else {
        const googleUpdatedMs = ev.updated ? new Date(ev.updated).getTime() : 0;
        const localUpdatedMs = existing.updatedAt
          ? new Date(existing.updatedAt).getTime()
          : 0;
        const lastSyncedMs = existing.lastSyncedAt
          ? new Date(existing.lastSyncedAt).getTime()
          : 0;
        const googleChanged = googleUpdatedMs > lastSyncedMs + 2000;
        const localChanged = localUpdatedMs > lastSyncedMs + 2000;

        if (googleChanged && localChanged) {
          if (conflictStrategy === "manual") {
            await db.collection(COLLECTIONS.ACTIVITIES).doc(existing.id).update({
              syncStatus: "conflict",
              updatedAt: now,
            });
            conflicts += 1;
            continue;
          }
          if (
            conflictStrategy === "teman_wins" ||
            (conflictStrategy === "newest_wins" && localUpdatedMs >= googleUpdatedMs)
          ) {
            continue;
          }
        } else if (!googleChanged) {
          continue;
        }

        await db.collection(COLLECTIONS.ACTIVITIES).doc(existing.id).update({
          title: ev.summary || existing.title,
          description: ev.description ?? existing.description,
          startAt: startIso,
          endAt: endIso,
          allDay,
          location: ev.location ?? existing.location,
          meetingUrl: meetUrl ?? existing.meetingUrl,
          googleEtag: ev.etag ?? null,
          googleUpdatedAt: ev.updated ?? now,
          syncStatus: "synced",
          lastSyncedAt: now,
          lastModifiedSource: "google",
          updatedAt: now,
        });
        updatedFromGoogle += 1;
      }
    }
  }

  // 2) EXPORT dari TEMAN ke Google Calendar
  if (direction === "both" || direction === "export") {
    for (const act of localActivities) {
      if (act.status === "cancelled") continue;
      const lastSyncedMs = act.lastSyncedAt
        ? new Date(act.lastSyncedAt).getTime()
        : 0;
      const localUpdatedMs = act.updatedAt ? new Date(act.updatedAt).getTime() : 0;
      const needsExport =
        !act.googleEventId ||
        act.syncStatus === "pending" ||
        (act.lastModifiedSource === "teman" && localUpdatedMs > lastSyncedMs + 2000);

      if (!needsExport) continue;

      const result = await exportActivityToGoogleCalendar(uid, act, {
        calendarId,
        createMeet: Boolean(
          params.createMeetForNew ?? preferences.autoCreateGoogleMeet
        ),
      });
      const now = new Date().toISOString();
      await db.collection(COLLECTIONS.ACTIVITIES).doc(act.id).update({
        googleCalendarId: result.googleCalendarId,
        googleEventId: result.googleEventId,
        googleEtag: result.googleEtag,
        googleUpdatedAt: result.googleUpdatedAt,
        meetingUrl: result.meetingUrl,
        syncStatus: "synced",
        lastSyncedAt: now,
        updatedAt: now,
      });
      exported += 1;
    }
  }

  const now = new Date().toISOString();
  await db
    .collection(COLLECTIONS.USERS)
    .doc(uid)
    .collection("integrations")
    .doc("google_calendar")
    .update({
      calendarId,
      lastSyncedAt: now,
      updatedAt: now,
    });

  return {
    calendarId,
    imported,
    updatedFromGoogle,
    exported,
    conflicts,
    syncedAt: now,
  };
}

export async function disconnectGoogleCalendar(uid: string): Promise<void> {
  const db = getAdminDb();
  const ref = db
    .collection(COLLECTIONS.USERS)
    .doc(uid)
    .collection("integrations")
    .doc("google_calendar");
  const snap = await ref.get();
  if (snap.exists) {
    try {
      const data = snap.data() as StoredGoogleIntegration;
      const creds = JSON.parse(
        decryptSecret(data.encryptedCredentials)
      ) as GoogleTokenPayload;
      const tokenToRevoke = creds.refresh_token || creds.access_token;
      if (tokenToRevoke) {
        await fetch(GOOGLE_REVOKE_URL, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ token: tokenToRevoke }).toString(),
        }).catch(() => {});
      }
    } catch {
      // Tetap hapus dokumen lokal meskipun revoke remote gagal
    }
    await ref.delete();
  }
  await db
    .collection(COLLECTIONS.USERS)
    .doc(uid)
    .collection("settings")
    .doc("preferences")
    .set(
      {
        googleCalendarSyncEnabled: false,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
}
