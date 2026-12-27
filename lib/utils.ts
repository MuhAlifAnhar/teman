import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Normalisasi nomor telepon ke format internasional digit saja (contoh: 0812... -> 62812...).
 */
export function normalizePhoneNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) {
    return digits.slice(2);
  }
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith("8") && digits.length >= 9 && digits.length <= 13) {
    return `62${digits}`;
  }
  return digits;
}

export function maskPhoneNumber(phone: string | null | undefined): string {
  if (!phone) return "-";
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 6) return "***";
  return `${digits.slice(0, 4)}****${digits.slice(-3)}`;
}

export function maskUid(uid: string): string {
  if (uid.length <= 8) return "****";
  return `${uid.slice(0, 4)}…${uid.slice(-4)}`;
}

export function isValidHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function getGoogleMapsUrl(location: string): string {
  const trimmed = location.trim();
  if (isValidHttpUrl(trimmed)) return trimmed;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trimmed)}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function sanitizeForLog(value: unknown): unknown {
  if (typeof value === "string") {
    return value
      .replace(/(key|token|secret|password|authorization)=[^&\s]+/gi, "$1=[REDACTED]")
      .slice(0, 500);
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map(sanitizeForLog);
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (/key|token|secret|password|authorization|credential|private/i.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = sanitizeForLog(v);
      }
    }
    return out;
  }
  return value;
}

export function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  // Coba parse langsung
  try {
    return JSON.parse(trimmed);
  } catch {
    // Strip markdown code fence
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch?.[1]) {
      return JSON.parse(fenceMatch[1].trim());
    }
    // Cari blok { ... } atau [ ... ] terluar
    const firstBrace = trimmed.indexOf("{");
    const lastBrace = trimmed.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }
    throw new Error("Respons AI tidak mengandung JSON yang valid.");
  }
}

export function getInitials(name: string | null | undefined, email?: string): string {
  const source = (name?.trim() || email?.split("@")[0] || "T").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}
