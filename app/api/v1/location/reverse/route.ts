import { NextResponse } from "next/server";
import { handleApiError, requireAuth } from "@/lib/auth/server";
import { DEFAULT_TIMEZONE } from "@/lib/constants";
import { inferIndonesianTimezone } from "@/lib/location";
import { enforceRateLimit } from "@/lib/usage";
import { reverseLocationSchema } from "@/lib/validation";

interface NominatimAddress {
  suburb?: string;
  village?: string;
  neighbourhood?: string;
  city_district?: string;
  town?: string;
  city?: string;
  municipality?: string;
  county?: string;
  state?: string;
  country?: string;
  country_code?: string;
}

interface NominatimResponse {
  display_name?: string;
  address?: NominatimAddress;
}

export async function POST(req: Request) {
  try {
    const ctx = await requireAuth(req);
    await enforceRateLimit(ctx.uid, "location_reverse", 20, 60);
    const body = await req.json();
    const { lat, lng } = reverseLocationSchema.parse(body);

    const fallbackLabel = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    const fallbackTz = inferIndonesianTimezone(lat, lng) ?? DEFAULT_TIMEZONE;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const url = new URL("https://nominatim.openstreetmap.org/reverse");
      url.searchParams.set("format", "jsonv2");
      url.searchParams.set("lat", String(lat));
      url.searchParams.set("lon", String(lng));
      url.searchParams.set("zoom", "14");
      url.searchParams.set("accept-language", "id");

      const res = await fetch(url.toString(), {
        headers: {
          "User-Agent": "TEMAN-App/1.0 (https://teman-appp.vercel.app)",
        },
        signal: controller.signal,
      });

      if (!res.ok) {
        return NextResponse.json({
          lat,
          lng,
          label: fallbackLabel,
          city: null,
          state: null,
          country: null,
          timezone: fallbackTz,
        });
      }

      const data = (await res.json()) as NominatimResponse;
      const addr = data.address ?? {};
      const locality =
        addr.city_district ||
        addr.suburb ||
        addr.village ||
        addr.town ||
        addr.neighbourhood ||
        null;
      const city = addr.city || addr.municipality || addr.county || null;
      const state = addr.state || null;
      const country = addr.country || null;

      const labelParts = Array.from(
        new Set([locality, city, state].filter((p): p is string => Boolean(p)))
      );
      const label =
        labelParts.length > 0
          ? labelParts.join(", ")
          : data.display_name?.split(",").slice(0, 3).join(",").trim() ||
            fallbackLabel;

      const timezone =
        inferIndonesianTimezone(lat, lng, state, addr.country_code) ?? fallbackTz;

      return NextResponse.json({
        lat,
        lng,
        label,
        city,
        state,
        country,
        timezone,
      });
    } catch {
      return NextResponse.json({
        lat,
        lng,
        label: fallbackLabel,
        city: null,
        state: null,
        country: null,
        timezone: fallbackTz,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return handleApiError(err);
  }
}
