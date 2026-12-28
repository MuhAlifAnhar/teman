import { DEFAULT_TIMEZONE } from "./constants";

export interface DetectedLocation {
  lat: number;
  lng: number;
  accuracy: number;
  label: string;
  timezone: string;
  city?: string | null;
  state?: string | null;
  country?: string | null;
}

const WITA_KEYWORDS = [
  "bali",
  "nusa tenggara barat",
  "ntb",
  "nusa tenggara timur",
  "ntt",
  "kalimantan selatan",
  "kalimantan timur",
  "kalimantan utara",
  "sulawesi selatan",
  "sulawesi tengah",
  "sulawesi tenggara",
  "sulawesi utara",
  "sulawesi barat",
  "gorontalo",
];

const WIT_KEYWORDS = [
  "maluku",
  "maluku utara",
  "papua",
  "papua barat",
  "papua selatan",
  "papua tengah",
  "papua pegunungan",
  "papua barat daya",
];

const WIB_KEYWORDS = [
  "jakarta",
  "jawa barat",
  "jawa tengah",
  "jawa timur",
  "yogyakarta",
  "banten",
  "aceh",
  "sumatera",
  "riau",
  "kepulauan riau",
  "jambi",
  "bengkulu",
  "lampung",
  "bangka belitung",
  "kalimantan barat",
  "kalimantan tengah",
];

/**
 * Menentukan zona waktu Indonesia berdasarkan provinsi/negara bagian atau koordinat bujur.
 */
export function inferIndonesianTimezone(
  lat: number,
  lng: number,
  state?: string | null,
  countryCode?: string | null
): string | null {
  const cc = (countryCode || "").toLowerCase();
  const st = (state || "").toLowerCase();

  if (st) {
    if (WIT_KEYWORDS.some((k) => st.includes(k))) return "Asia/Jayapura";
    if (WITA_KEYWORDS.some((k) => st.includes(k))) return "Asia/Makassar";
    if (WIB_KEYWORDS.some((k) => st.includes(k))) return "Asia/Jakarta";
  }

  // Fallback koordinat untuk Indonesia (sekitar lat -11..6, lng 95..141)
  if (cc === "id" || (lat >= -11.5 && lat <= 6.5 && lng >= 94.5 && lng <= 141.5)) {
    if (lng >= 125.5) return "Asia/Jayapura";
    if (lng >= 114.5) return "Asia/Makassar";
    return "Asia/Jakarta";
  }

  if (cc === "sg") return "Asia/Singapore";
  if (cc === "my") return "Asia/Kuala_Lumpur";
  return null;
}

export function isValidTimeZone(tz: string | null | undefined): boolean {
  if (!tz) return false;
  try {
    Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Zona waktu perangkat (diatur otomatis oleh OS berdasarkan jaringan/lokasi).
 */
export function detectBrowserTimezone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (isValidTimeZone(resolved)) return resolved;
  } catch {
    // fallback di bawah
  }
  return DEFAULT_TIMEZONE;
}

/**
 * Deteksi zona waktu otomatis dari live location (GPS).
 * Jika izin GPS ditolak / tidak tersedia, otomatis memakai zona waktu perangkat.
 */
export async function detectTimezoneFromLiveLocation(): Promise<{
  timezone: string;
  source: "gps" | "device";
  coords: { lat: number; lng: number; accuracy: number } | null;
}> {
  const deviceTz = detectBrowserTimezone();
  try {
    const coords = await requestBrowserCoordinates();
    const tz = inferIndonesianTimezone(coords.lat, coords.lng) ?? deviceTz;
    return { timezone: tz, source: "gps", coords };
  } catch {
    return { timezone: deviceTz, source: "device", coords: null };
  }
}

export function requestBrowserCoordinates(): Promise<{
  lat: number;
  lng: number;
  accuracy: number;
}> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      reject(new Error("Browser ini tidak mendukung deteksi lokasi perangkat (GPS)."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy || 0),
        });
      },
      (err) => {
        switch (err.code) {
          case err.PERMISSION_DENIED:
            reject(
              new Error(
                "Izin lokasi ditolak oleh browser. Anda tetap dapat memilih lokasi & zona waktu secara manual."
              )
            );
            break;
          case err.POSITION_UNAVAILABLE:
            reject(
              new Error(
                "Lokasi perangkat tidak tersedia saat ini. Pastikan GPS / Location Service aktif."
              )
            );
            break;
          case err.TIMEOUT:
            reject(
              new Error(
                "Deteksi lokasi melewati batas waktu. Coba lagi atau atur secara manual."
              )
            );
            break;
          default:
            reject(new Error("Gagal mendapatkan lokasi perangkat."));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12_000,
        maximumAge: 60_000,
      }
    );
  });
}

export function formatCoordsLabel(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}
