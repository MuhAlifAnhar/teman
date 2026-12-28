"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  LocateFixed,
  MapPin,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/empty-state";
import { AutoTimezoneField } from "@/components/shared/auto-timezone-field";
import { apiFetch } from "@/lib/api/client";
import { DEFAULT_TIMEZONE } from "@/lib/constants";
import { formatIndonesianDateTime } from "@/lib/datetime";
import {
  detectBrowserTimezone,
  formatCoordsLabel,
  inferIndonesianTimezone,
  requestBrowserCoordinates,
} from "@/lib/location";
import { getGoogleMapsUrl } from "@/lib/utils";

export default function ProfileSettingsPage() {
  const router = useRouter();
  const { firebaseUser, profile, usage, quotas, refreshProfile, signOut } = useAuth();

  const [name, setName] = React.useState("");
  const [phoneNumber, setPhoneNumber] = React.useState("");
  const [timezone, setTimezone] = React.useState<string>(DEFAULT_TIMEZONE);
  const [locationLabel, setLocationLabel] = React.useState("");
  const [locationLat, setLocationLat] = React.useState<number | null>(null);
  const [locationLng, setLocationLng] = React.useState<number | null>(null);
  const [locationSource, setLocationSource] = React.useState<"gps" | "manual" | null>(null);
  const [detectingLoc, setDetectingLoc] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const [deleteConfirmText, setDeleteConfirmText] = React.useState("");
  const [deleting, setDeleting] = React.useState(false);

  React.useEffect(() => {
    if (profile) {
      setName(profile.name || "");
      setPhoneNumber(profile.phoneNumber || "");
      setTimezone(profile.timezone || DEFAULT_TIMEZONE);
      setLocationLabel(profile.locationLabel || "");
      setLocationLat(profile.locationLat ?? null);
      setLocationLng(profile.locationLng ?? null);
      setLocationSource(profile.locationSource ?? null);
    }
  }, [profile]);

  const handleDetectLiveLocation = async () => {
    setDetectingLoc(true);
    try {
      const coords = await requestBrowserCoordinates();
      let label = formatCoordsLabel(coords.lat, coords.lng);
      let detectedTz =
        inferIndonesianTimezone(coords.lat, coords.lng) ?? detectBrowserTimezone();

      try {
        const rev = await apiFetch<{
          label: string;
          timezone: string;
        }>("/api/v1/location/reverse", {
          method: "POST",
          body: JSON.stringify({ lat: coords.lat, lng: coords.lng }),
        });
        if (rev.label) label = rev.label;
        if (rev.timezone) detectedTz = rev.timezone;
      } catch {
        // Fallback ke koordinat jika reverse geocoding gagal
      }

      setLocationLabel(label);
      setLocationLat(coords.lat);
      setLocationLng(coords.lng);
      setTimezone(detectedTz);
      setLocationSource("gps");

      await apiFetch("/api/v1/users/me", {
        method: "PATCH",
        body: JSON.stringify({
          locationLabel: label,
          locationLat: coords.lat,
          locationLng: coords.lng,
          locationSource: "gps",
          timezone: detectedTz,
        }),
      });
      await refreshProfile();
      toast.success(
        `Lokasi diperbarui dari GPS: ${label}. Anda tetap bisa mengubah teks lokasi atau zona waktu secara manual.`
      );
    } catch (err) {
      // Fallback otomatis: gunakan zona waktu perangkat
      const deviceTz = detectBrowserTimezone();
      setTimezone(deviceTz);
      try {
        await apiFetch("/api/v1/users/me", {
          method: "PATCH",
          body: JSON.stringify({ timezone: deviceTz }),
        });
        await refreshProfile();
      } catch {
        // abaikan
      }
      toast.error(
        `${err instanceof Error ? err.message : "Gagal mendeteksi lokasi perangkat."} Zona waktu disesuaikan otomatis dari perangkat (${deviceTz}).`
      );
    } finally {
      setDetectingLoc(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const trimmedLoc = locationLabel.trim() || null;
      const labelChanged = trimmedLoc !== (profile?.locationLabel || null);
      const nextSource =
        trimmedLoc === null ? null : labelChanged ? "manual" : locationSource;

      // Zona waktu TIDAK dikirim: selalu otomatis mengikuti live location perangkat
      await apiFetch("/api/v1/users/me", {
        method: "PATCH",
        body: JSON.stringify({
          name: name.trim(),
          phoneNumber: phoneNumber.trim() || null,
          locationLabel: trimmedLoc,
          locationLat: labelChanged ? null : locationLat,
          locationLng: labelChanged ? null : locationLng,
          locationSource: nextSource,
        }),
      });
      await refreshProfile();
      toast.success("Profil & lokasi berhasil disimpan.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan profil.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== "HAPUS") {
      toast.error('Ketik "HAPUS" untuk mengonfirmasi penghapusan akun.');
      return;
    }
    setDeleting(true);
    try {
      await apiFetch("/api/v1/users/me", { method: "DELETE" });
      await signOut();
      toast.success("Akun dan seluruh data Anda telah dihapus.");
      router.replace("/");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus akun.");
    } finally {
      setDeleting(false);
    }
  };

  const mapsTarget =
    locationLat !== null && locationLng !== null
      ? `https://www.google.com/maps/search/?api=1&query=${locationLat},${locationLng}`
      : locationLabel.trim()
        ? getGoogleMapsUrl(locationLabel)
        : null;

  return (
    <div className="space-y-5 max-w-3xl">
      <Link
        href="/settings"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Kembali ke Pengaturan
      </Link>

      <PageHeader
        title="Profil & Akun"
        description="Kelola informasi dasar, lokasi perangkat (GPS/manual), zona waktu, dan keamanan akun Anda."
      />

      <Card>
        <CardHeader>
          <CardTitle>Informasi Profil &amp; Lokasi</CardTitle>
          <CardDescription>
            Email:{" "}
            <strong className="text-slate-800">{firebaseUser?.email}</strong>{" "}
            {firebaseUser?.emailVerified ? (
              <Badge variant="success" className="ml-1.5">
                <CheckCircle2 className="h-3 w-3" />
                Terverifikasi
              </Badge>
            ) : (
              <Badge variant="warning" className="ml-1.5">
                Belum Verifikasi
              </Badge>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="pf-name">Nama Lengkap</Label>
              <Input
                id="pf-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="pf-phone">Nomor WhatsApp</Label>
                <Input
                  id="pf-phone"
                  type="tel"
                  placeholder="0812xxxxxxxx"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                />
                <p className="text-[11px] text-slate-500">
                  Otomatis dinormalisasi ke format internasional (62xxx).
                </p>
              </div>
              <div className="space-y-1.5">
                <Label>Zona Waktu (Otomatis)</Label>
                <AutoTimezoneField
                  timezone={timezone}
                  source={locationSource === "gps" ? "gps" : "device"}
                  detecting={detectingLoc}
                  onRedetect={handleDetectLiveLocation}
                />
              </div>
            </div>

            {/* Live Location & Manual Override */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Label htmlFor="pf-loc" className="inline-flex items-center gap-1.5 text-slate-800">
                    <MapPin className="h-3.5 w-3.5 text-indigo-600" />
                    Lokasi Perangkat
                  </Label>
                  {locationSource === "gps" && (
                    <Badge variant="success">Live GPS</Badge>
                  )}
                  {locationSource === "manual" && (
                    <Badge variant="secondary">Diubah Manual</Badge>
                  )}
                  {!locationSource && !locationLabel && (
                    <Badge variant="outline">Belum Diatur</Badge>
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={detectingLoc}
                  onClick={handleDetectLiveLocation}
                  className="bg-white"
                >
                  <LocateFixed className="h-3.5 w-3.5 text-indigo-600" />
                  Deteksi Lokasi (GPS)
                </Button>
              </div>

              <Input
                id="pf-loc"
                placeholder="Contoh: Makassar, Sulawesi Selatan atau tempel link Google Maps"
                value={locationLabel}
                onChange={(e) => {
                  setLocationLabel(e.target.value);
                  setLocationSource("manual");
                }}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  Anda bebas mengubah teks lokasi ini secara manual meskipun sudah terisi dari GPS.
                  Zona waktu tetap otomatis mengikuti lokasi perangkat.
                </span>
                {mapsTarget && (
                  <a
                    href={mapsTarget}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline shrink-0"
                  >
                    Buka di Google Maps
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              {profile?.locationUpdatedAt && (
                <p className="text-[11px] text-slate-400">
                  Terakhir diperbarui:{" "}
                  {formatIndonesianDateTime(profile.locationUpdatedAt, timezone)}
                </p>
              )}
            </div>

            <div className="pt-1">
              <Button type="submit" loading={saving}>
                Simpan Profil
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {usage && quotas && (
        <Card>
          <CardHeader>
            <CardTitle>
              Paket &amp; Kuota ({profile?.plan === "premium" ? "Premium" : "Gratis"})
            </CardTitle>
            <CardDescription>
              Monitoring penggunaan bulan {usage.month}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-slate-500">Aktivitas</p>
              <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {usage.activitiesCount}/{quotas.maxActivitiesPerMonth}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-slate-500">WhatsApp</p>
              <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {usage.whatsappSentCount}/{quotas.maxWhatsappPerMonth}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-slate-500">AI Assistant</p>
              <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {usage.aiRequestsCount}/{quotas.maxAiRequestsPerMonth}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-slate-500">Google Sync</p>
              <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {usage.googleSyncCount}/{quotas.maxGoogleSyncPerMonth}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="border-red-200/80">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-red-700">
            <AlertTriangle className="h-4 w-4" />
            Zona Bahaya — Hapus Akun
          </CardTitle>
          <CardDescription>
            Menghapus akun akan menghapus secara permanen seluruh aktivitas, checklist,
            proyek, reminder, riwayat notifikasi, koneksi Google Calendar, dan akun Firebase Auth Anda.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5 max-w-sm">
            <Label htmlFor="confirm-del">Ketik HAPUS untuk konfirmasi</Label>
            <Input
              id="confirm-del"
              placeholder="HAPUS"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
            />
          </div>
          <Button
            variant="destructive"
            loading={deleting}
            disabled={deleteConfirmText !== "HAPUS"}
            onClick={handleDeleteAccount}
          >
            <Trash2 className="h-4 w-4" />
            Hapus Akun Permanen
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
