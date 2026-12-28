import { DEFAULT_TIMEZONE } from "./constants";
import type { QuietHoursConfig } from "./types";

export function safeTimeZone(tz?: string | null): string {
  const candidate = tz || DEFAULT_TIMEZONE;
  try {
    Intl.DateTimeFormat("id-ID", { timeZone: candidate });
    return candidate;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

export function getTimezoneAbbr(tz: string, date?: Date): string {
  const safeTz = safeTimeZone(tz);
  if (safeTz === "Asia/Makassar") return "WITA";
  if (safeTz === "Asia/Jakarta") return "WIB";
  if (safeTz === "Asia/Jayapura") return "WIT";
  if (safeTz === "Asia/Singapore") return "SGT";
  if (safeTz === "Asia/Kuala_Lumpur") return "MYT";
  if (safeTz === "UTC") return "UTC";
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: safeTz,
      timeZoneName: "short",
    }).formatToParts(date ?? new Date());
    return parts.find((p) => p.type === "timeZoneName")?.value ?? safeTz;
  } catch {
    return safeTz;
  }
}

export function getLocalParts(date: Date, timeZone: string) {
  const tz = safeTimeZone(timeZone);
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const lookup = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  const hourRaw = lookup("hour");
  return {
    year: lookup("year"),
    month: lookup("month"),
    day: lookup("day"),
    hour: hourRaw === 24 ? 0 : hourRaw,
    minute: lookup("minute"),
    second: lookup("second"),
  };
}

export function formatLocalDateKey(date: Date, timeZone: string): string {
  const p = getLocalParts(date, timeZone);
  return `${String(p.year).padStart(4, "0")}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

export function formatIndonesianDate(
  iso: string | Date,
  timeZone = DEFAULT_TIMEZONE,
  options?: { includeWeekday?: boolean; shortMonth?: boolean }
): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: safeTimeZone(timeZone),
    weekday: options?.includeWeekday ? "long" : undefined,
    day: "numeric",
    month: options?.shortMonth ? "short" : "long",
    year: "numeric",
  }).format(date);
}

export function formatIndonesianTime(
  iso: string | Date,
  timeZone = DEFAULT_TIMEZONE,
  includeAbbr = true
): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return "-";
  const p = getLocalParts(date, timeZone);
  const hhmm = `${String(p.hour).padStart(2, "0")}.${String(p.minute).padStart(2, "0")}`;
  return includeAbbr ? `${hhmm} ${getTimezoneAbbr(timeZone, date)}` : hhmm;
}

export function formatIndonesianDateTime(
  iso: string | Date,
  timeZone = DEFAULT_TIMEZONE
): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return "-";
  return `${formatIndonesianDate(date, timeZone, { shortMonth: true })}, ${formatIndonesianTime(date, timeZone)}`;
}

export function getGreetingByTimezone(timeZone = DEFAULT_TIMEZONE, now = new Date()): string {
  const { hour } = getLocalParts(now, timeZone);
  if (hour >= 4 && hour < 11) return "Selamat pagi";
  if (hour >= 11 && hour < 15) return "Selamat siang";
  if (hour >= 15 && hour < 18) return "Selamat sore";
  return "Selamat malam";
}

export function getRelativeTimeLabel(iso: string, now = new Date()): string {
  const target = new Date(iso).getTime();
  const diffMs = target - now.getTime();
  const absMin = Math.round(Math.abs(diffMs) / 60000);
  if (absMin < 1) return "Sekarang";
  const prefix = diffMs > 0 ? "Dalam " : "";
  const suffix = diffMs < 0 ? " yang lalu" : "";
  if (absMin < 60) return `${prefix}${absMin} menit${suffix}`;
  const absHour = Math.round(absMin / 60);
  if (absHour < 48) return `${prefix}${absHour} jam${suffix}`;
  const absDay = Math.round(absHour / 24);
  return `${prefix}${absDay} hari${suffix}`;
}

export function formatOffsetLabel(offsetMinutes: number): string {
  if (offsetMinutes >= 1440 && offsetMinutes % 1440 === 0) {
    return `${offsetMinutes / 1440} hari sebelumnya`;
  }
  if (offsetMinutes >= 60 && offsetMinutes % 60 === 0) {
    return `${offsetMinutes / 60} jam sebelumnya`;
  }
  if (offsetMinutes >= 60) {
    const h = Math.floor(offsetMinutes / 60);
    const m = offsetMinutes % 60;
    return `${h} jam ${m} menit sebelumnya`;
  }
  return `${offsetMinutes} menit sebelumnya`;
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((n) => Number(n));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

/**
 * Konversi waktu lokal (YYYY-MM-DD, HH, mm) di timezone tertentu menjadi Date UTC.
 */
export function zonedDateTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string
): Date {
  const tz = safeTimeZone(timeZone);
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, 0);
  const local = getLocalParts(new Date(utcGuess), tz);
  const representedUtc = Date.UTC(
    local.year,
    local.month - 1,
    local.day,
    local.hour,
    local.minute,
    0
  );
  const offsetMs = representedUtc - utcGuess;
  return new Date(utcGuess - offsetMs);
}

/**
 * Memeriksa apakah waktu berada di jam tenang.
 * Mengembalikan null bila harus di-skip, atau Date baru bila di-defer.
 */
export function applyQuietHours(
  scheduledAt: Date,
  quietHours: QuietHoursConfig | undefined,
  timeZone: string
): Date | null {
  if (!quietHours || !quietHours.enabled) return scheduledAt;
  const startMin = parseTimeToMinutes(quietHours.start);
  const endMin = parseTimeToMinutes(quietHours.end);
  if (startMin === endMin) return scheduledAt;

  const parts = getLocalParts(scheduledAt, timeZone);
  const curMin = parts.hour * 60 + parts.minute;

  const inQuiet =
    startMin < endMin
      ? curMin >= startMin && curMin < endMin
      : curMin >= startMin || curMin < endMin;

  if (!inQuiet) return scheduledAt;
  if (quietHours.behavior === "skip") return null;

  // Defer ke akhir jam tenang berikutnya
  const endHour = Math.floor(endMin / 60);
  const endMinute = endMin % 60;
  let targetDay = parts.day;
  if (startMin > endMin && curMin >= startMin) {
    targetDay += 1;
  }
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, targetDay, 12, 0, 0));
  const y = shifted.getUTCFullYear();
  const m = shifted.getUTCMonth() + 1;
  const d = shifted.getUTCDate();
  return zonedDateTimeToUtc(y, m, d, endHour, endMinute, timeZone);
}

/**
 * Ubah nilai dari `<input type="datetime-local" />` (format `YYYY-MM-DDTHH:mm`)
 * dengan timezone tertentu menjadi ISO UTC string.
 */
export function localInputToUtcIso(value: string, timeZone: string): string {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return new Date(value).toISOString();
  const [, y, m, d, h, min] = match;
  return zonedDateTimeToUtc(
    Number(y),
    Number(m),
    Number(d),
    Number(h),
    Number(min),
    timeZone
  ).toISOString();
}

/**
 * Ubah ISO UTC menjadi string `YYYY-MM-DDTHH:mm` sesuai timezone untuk `<input type="datetime-local" />`.
 */
export function utcIsoToLocalInput(iso: string, timeZone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const p = getLocalParts(date, timeZone);
  return `${String(p.year).padStart(4, "0")}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}T${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

export function getCurrentMonthKey(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function getStartAndEndOfLocalDayUtc(date: Date, timeZone: string) {
  const p = getLocalParts(date, timeZone);
  const start = zonedDateTimeToUtc(p.year, p.month, p.day, 0, 0, timeZone);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000 - 1);
  return { start, end };
}
