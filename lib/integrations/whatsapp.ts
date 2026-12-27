import { AppError, getWhatsAppEnv } from "../env";
import {
  formatIndonesianDate,
  formatIndonesianTime,
  formatLocalDateKey,
} from "../datetime";
import { normalizePhoneNumber, sanitizeForLog } from "../utils";
import type { Activity, ChecklistItem } from "../types";

export interface ApiWaResult {
  ok: boolean;
  statusCode: number;
  rawResponse: Record<string, unknown>;
  errorMessage?: string;
}

const REQUEST_TIMEOUT_MS = 12_000;

async function postApiWaForm(
  endpointPath: string,
  params: Record<string, string>
): Promise<ApiWaResult> {
  const { apiUrl, apiKey } = getWhatsAppEnv();
  const body = new URLSearchParams({ key: apiKey, ...params });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${apiUrl}${endpointPath}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
      signal: controller.signal,
    });

    const text = await res.text();
    let parsed: Record<string, unknown>;
    try {
      const json = JSON.parse(text);
      parsed =
        json && typeof json === "object"
          ? (sanitizeForLog(json) as Record<string, unknown>)
          : { value: sanitizeForLog(json) };
    } catch {
      parsed = { rawText: String(sanitizeForLog(text)) };
    }

    // Deteksi kegagalan umum dari response ApiWa
    const explicitFailure =
      parsed.status === false ||
      parsed.success === false ||
      (typeof parsed.status === "string" &&
        /^(error|fail|failed|gagal)$/i.test(parsed.status));

    const ok = res.ok && !explicitFailure;
    const errorMessage = !ok
      ? String(
          parsed.message ||
            parsed.error ||
            parsed.msg ||
            `ApiWa mengembalikan status HTTP ${res.status}`
        )
      : undefined;

    return {
      ok,
      statusCode: res.status,
      rawResponse: parsed,
      errorMessage,
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return {
        ok: false,
        statusCode: 504,
        rawResponse: { error: "timeout" },
        errorMessage: "Koneksi ke server WhatsApp ApiWa melewati batas waktu (timeout).",
      };
    }
    const msg = err instanceof Error ? err.message : "Gagal menghubungi ApiWa.";
    return {
      ok: false,
      statusCode: 502,
      rawResponse: { error: String(sanitizeForLog(msg)) },
      errorMessage: `Gagal menghubungi server WhatsApp ApiWa: ${msg}`,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function sendWhatsAppMessage(
  phoneNo: string,
  message: string
): Promise<ApiWaResult> {
  const normalized = normalizePhoneNumber(phoneNo);
  if (normalized.length < 8) {
    throw new AppError("Nomor WhatsApp tidak valid.", 400, "INVALID_PHONE");
  }
  return postApiWaForm("/ApiWa/sendMessesage", {
    phone_no: normalized,
    message,
  });
}

export async function sendWhatsAppMedia(
  phoneNo: string,
  message: string,
  mediaUrl: string
): Promise<ApiWaResult> {
  const normalized = normalizePhoneNumber(phoneNo);
  if (normalized.length < 8) {
    throw new AppError("Nomor WhatsApp tidak valid.", 400, "INVALID_PHONE");
  }
  return postApiWaForm("/ApiWa/sendMessesageMedia", {
    phone_no: normalized,
    message,
    url: mediaUrl,
  });
}

export async function sendWhatsAppGroupMessage(
  groupId: string,
  message: string
): Promise<ApiWaResult> {
  const trimmed = groupId.trim();
  if (!trimmed) {
    throw new AppError("Group ID WhatsApp tidak boleh kosong.", 400, "INVALID_GROUP_ID");
  }
  return postApiWaForm("/ApiWa/sendMessesageGroup", {
    group_id: trimmed,
    message,
  });
}

export async function sendWhatsAppGroupMedia(
  groupId: string,
  message: string,
  mediaUrl: string
): Promise<ApiWaResult> {
  const trimmed = groupId.trim();
  if (!trimmed) {
    throw new AppError("Group ID WhatsApp tidak boleh kosong.", 400, "INVALID_GROUP_ID");
  }
  return postApiWaForm("/ApiWa/sendMessesageMediaGroup", {
    group_id: trimmed,
    message,
    url: mediaUrl,
  });
}

export async function checkWhatsAppNumber(phoneNo: string): Promise<ApiWaResult> {
  const normalized = normalizePhoneNumber(phoneNo);
  if (normalized.length < 8) {
    throw new AppError("Nomor WhatsApp tidak valid.", 400, "INVALID_PHONE");
  }
  return postApiWaForm("/ApiWa/cekWhatsappNumber", {
    phone_no: normalized,
  });
}

/**
 * Format pesan reminder WhatsApp sesuai template PRD TEMAN v1.0.
 */
export function buildReminderWhatsAppMessage(params: {
  activity: Activity;
  checklists: ChecklistItem[];
  reminderLabel: string;
  timeZone: string;
  userName?: string;
}): string {
  const { activity, checklists, timeZone, userName } = params;
  const now = new Date();
  const startDate = new Date(activity.startAt);
  const todayKey = formatLocalDateKey(now, timeZone);
  const tomorrowKey = formatLocalDateKey(
    new Date(now.getTime() + 24 * 60 * 60 * 1000),
    timeZone
  );
  const activityKey = formatLocalDateKey(startDate, timeZone);

  let heading = "AKTIVITAS MENDATANG";
  if (activityKey === todayKey) {
    heading = "AKTIVITAS HARI INI";
  } else if (activityKey === tomorrowKey) {
    heading = "AKTIVITAS BESOK";
  }

  const lines: string[] = [];
  lines.push(
    userName
      ? `Halo ${userName}! TEMAN mengingatkan aktivitas kamu.`
      : "Halo! TEMAN mengingatkan aktivitas kamu."
  );
  lines.push("");
  lines.push(`📅 ${heading}`);
  lines.push("");
  lines.push(`Nama: ${activity.title}`);
  if (activity.allDay) {
    lines.push(`Tanggal: ${formatIndonesianDate(activity.startAt, timeZone, { includeWeekday: true })} (Sepanjang hari)`);
  } else {
    lines.push(
      `Tanggal: ${formatIndonesianDate(activity.startAt, timeZone, { includeWeekday: true })}`
    );
    lines.push(`Waktu: ${formatIndonesianTime(activity.startAt, timeZone)}`);
  }
  if (activity.description?.trim()) {
    lines.push(`Keterangan: ${activity.description.trim().slice(0, 280)}`);
  }
  if (activity.location?.trim()) {
    lines.push(`Lokasi: ${activity.location.trim()}`);
  }
  if (activity.meetingUrl?.trim()) {
    lines.push(`Link Meeting: ${activity.meetingUrl.trim()}`);
  }

  if (checklists.length > 0) {
    lines.push("");
    lines.push("📋 PERSIAPAN:");
    let pendingCount = 0;
    for (const item of checklists.slice(0, 12)) {
      if (!item.isCompleted) pendingCount += 1;
      lines.push(
        `- ${item.title}: ${item.isCompleted ? "Sudah selesai." : "Belum selesai."}`
      );
    }
    if (checklists.length > 12) {
      lines.push(`- ...dan ${checklists.length - 12} item lainnya.`);
    }
    lines.push("");
    if (pendingCount > 0) {
      lines.push(`Ada ${pendingCount} persiapan yang belum diselesaikan.`);
    } else {
      lines.push("Semua persiapan sudah selesai. Mantap!");
    }
  } else if (activity.preparationNotes?.trim()) {
    lines.push("");
    lines.push(`📋 CATATAN PERSIAPAN:\n${activity.preparationNotes.trim().slice(0, 300)}`);
  }

  lines.push("");
  lines.push("Jangan lupa persiapkan kegiatanmu!");
  return lines.join("\n");
}
