"use client";

import * as React from "react";
import Link from "next/link";
import { LocateFixed, MapPin, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/client";
import { getTimezoneAbbr } from "@/lib/datetime";
import {
  detectBrowserTimezone,
  formatCoordsLabel,
  inferIndonesianTimezone,
  requestBrowserCoordinates,
} from "@/lib/location";

const LIVE_REFRESH_STALE_MS = 15 * 60 * 1000;

export function LocationPermissionPrompt() {
  const { firebaseUser, profile, refreshProfile } = useAuth();
  const [visible, setVisible] = React.useState(false);
  const [detecting, setDetecting] = React.useState(false);
  const checkedRef = React.useRef<string | null>(null);

  const syncDeviceTimezoneIfNeeded = React.useCallback(async () => {
    if (!firebaseUser || !profile) return;
    const deviceTz = detectBrowserTimezone();
    if (deviceTz && deviceTz !== profile.timezone) {
      try {
        await apiFetch("/api/v1/users/me", {
          method: "PATCH",
          body: JSON.stringify({ timezone: deviceTz }),
        });
        await refreshProfile();
      } catch {
        // Non-blocking
      }
    }
  }, [firebaseUser, profile, refreshProfile]);

  const syncLiveLocation = React.useCallback(
    async (silent: boolean, timezoneOnly = false) => {
      if (!firebaseUser) return;
      if (!silent) setDetecting(true);
      try {
        const coords = await requestBrowserCoordinates();
        let label = formatCoordsLabel(coords.lat, coords.lng);
        let timezone =
          inferIndonesianTimezone(coords.lat, coords.lng) ??
          detectBrowserTimezone();

        try {
          const rev = await apiFetch<{
            label: string;
            timezone: string | null;
          }>("/api/v1/location/reverse", {
            method: "POST",
            body: JSON.stringify({ lat: coords.lat, lng: coords.lng }),
          });
          if (rev.label) label = rev.label;
          if (rev.timezone) timezone = rev.timezone;
        } catch {
          // Gunakan hasil inferensi koordinat / zona waktu perangkat
        }

        if (timezoneOnly) {
          if (profile && timezone !== profile.timezone) {
            await apiFetch("/api/v1/users/me", {
              method: "PATCH",
              body: JSON.stringify({ timezone }),
            });
            await refreshProfile();
          }
          return;
        }

        await apiFetch("/api/v1/users/me", {
          method: "PATCH",
          body: JSON.stringify({
            locationLabel: label,
            locationLat: coords.lat,
            locationLng: coords.lng,
            locationSource: "gps",
            timezone,
          }),
        });

        await refreshProfile();
        setVisible(false);
        if (!silent) {
          toast.success(
            `Lokasi terdeteksi: ${label} (zona waktu otomatis: ${getTimezoneAbbr(timezone)}).`
          );
        }
      } catch (err) {
        if (silent) {
          await syncDeviceTimezoneIfNeeded();
        } else {
          await syncDeviceTimezoneIfNeeded();
          toast.error(
            err instanceof Error
              ? err.message
              : "Gagal mendapatkan lokasi perangkat."
          );
          setVisible(false);
        }
      } finally {
        if (!silent) setDetecting(false);
      }
    },
    [firebaseUser, profile, refreshProfile, syncDeviceTimezoneIfNeeded]
  );

  React.useEffect(() => {
    if (!firebaseUser || !profile) return;
    if (checkedRef.current === firebaseUser.uid) return;
    if (typeof window === "undefined") return;

    checkedRef.current = firebaseUser.uid;

    const storageKey = `teman_location_prompt_dismissed_${firebaseUser.uid}`;
    const dismissed = window.sessionStorage.getItem(storageKey) === "1";

    const lastUpdatedMs = profile.locationUpdatedAt
      ? new Date(profile.locationUpdatedAt).getTime()
      : 0;
    const isStale =
      !profile.locationLabel || Date.now() - lastUpdatedMs > LIVE_REFRESH_STALE_MS;

    const checkPermission = async () => {
      if (!("geolocation" in navigator)) {
        await syncDeviceTimezoneIfNeeded();
        return;
      }

      try {
        if ("permissions" in navigator && navigator.permissions.query) {
          const status = await navigator.permissions.query({
            name: "geolocation",
          });
          if (status.state === "granted") {
            if (profile.locationSource === "manual") {
              // Hormati teks lokasi manual user; tetap perbarui zona waktu dari GPS
              await syncLiveLocation(true, true);
            } else if (isStale) {
              await syncLiveLocation(true, false);
            } else {
              await syncDeviceTimezoneIfNeeded();
            }
            return;
          }
          if (status.state === "denied") {
            await syncDeviceTimezoneIfNeeded();
            return;
          }
        }
      } catch {
        // Fallback jika Permissions API tidak mendukung geolocation (mis. iOS Safari lama)
      }

      // Sinkronkan zona waktu perangkat terlebih dahulu meski GPS belum diizinkan
      await syncDeviceTimezoneIfNeeded();

      if (
        !dismissed &&
        !profile.locationLabel &&
        profile.locationSource !== "manual"
      ) {
        setVisible(true);
      }
    };

    checkPermission();
  }, [firebaseUser, profile, syncLiveLocation, syncDeviceTimezoneIfNeeded]);

  const handleDismiss = () => {
    if (firebaseUser && typeof window !== "undefined") {
      window.sessionStorage.setItem(
        `teman_location_prompt_dismissed_${firebaseUser.uid}`,
        "1"
      );
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className="mx-4 mt-3 lg:mx-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-xs text-indigo-950">
      <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
        <MapPin className="h-4 w-4 shrink-0 text-indigo-600 mt-0.5 sm:mt-0" />
        <p className="leading-relaxed">
          Aktifkan <strong>lokasi perangkat (GPS)</strong> agar TEMAN dapat mendeteksi
          kota &amp; zona waktu Anda secara otomatis. Teks lokasi tetap bisa diubah
          manual kapan saja.
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <Button
          size="sm"
          loading={detecting}
          onClick={() => syncLiveLocation(false, false)}
          className="h-8 text-xs"
        >
          <LocateFixed className="h-3.5 w-3.5" />
          Aktifkan Lokasi
        </Button>
        <Button variant="outline" size="sm" asChild className="h-8 text-xs bg-white">
          <Link href="/settings/profile" onClick={handleDismiss}>
            Ubah Lokasi
          </Link>
        </Button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Tutup pengingat lokasi"
          className="rounded-md p-1 text-indigo-500 hover:bg-indigo-100 hover:text-indigo-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
