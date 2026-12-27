"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  Link2,
  RefreshCw,
  Unlink,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/ui/empty-state";
import { apiFetch } from "@/lib/api/client";
import { formatIndonesianDateTime } from "@/lib/datetime";
import type { IntegrationSummary } from "@/lib/types";

interface SyncSummary {
  calendarId: string;
  imported: number;
  updatedFromGoogle: number;
  exported: number;
  conflicts: number;
  syncedAt: string;
}

export default function GoogleCalendarSettingsPage() {
  const searchParams = useSearchParams();
  const { profile, preferences, refreshProfile } = useAuth();
  const tz = preferences?.timezone || profile?.timezone || "Asia/Makassar";

  const [meta, setMeta] = React.useState<IntegrationSummary["googleCalendar"] | null>(null);
  const [calendarId, setCalendarId] = React.useState("primary");
  const [conflictStrategy, setConflictStrategy] = React.useState<
    "newest_wins" | "teman_wins" | "google_wins" | "manual"
  >("newest_wins");
  const [autoMeet, setAutoMeet] = React.useState(false);
  const [direction, setDirection] = React.useState<"both" | "import" | "export">("both");
  const [connecting, setConnecting] = React.useState(false);
  const [syncing, setSyncing] = React.useState(false);
  const [disconnecting, setDisconnecting] = React.useState(false);
  const [lastResult, setLastResult] = React.useState<SyncSummary | null>(null);

  const loadMeta = React.useCallback(async () => {
    try {
      const res = await apiFetch<IntegrationSummary>("/api/v1/integrations");
      setMeta(res.googleCalendar);
      setCalendarId(res.googleCalendar.calendarId || "primary");
      setConflictStrategy(res.googleCalendar.conflictStrategy || "newest_wins");
      setAutoMeet(Boolean(res.googleCalendar.autoCreateGoogleMeet));
    } catch {
      // handled
    }
  }, []);

  React.useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  React.useEffect(() => {
    if (searchParams.get("connected") === "1") {
      toast.success("Akun Google Calendar berhasil dihubungkan!");
      loadMeta();
    } else if (searchParams.get("error")) {
      toast.error(searchParams.get("error") || "Gagal menghubungkan Google Calendar.");
    }
  }, [searchParams, loadMeta]);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const res = await apiFetch<{ authUrl: string }>(
        "/api/v1/integrations/google/connect"
      );
      window.location.href = res.authUrl;
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal memulai otorisasi Google."
      );
      setConnecting(false);
    }
  };

  const handleSavePrefs = async () => {
    try {
      await apiFetch("/api/v1/users/me", {
        method: "PATCH",
        body: JSON.stringify({
          preferences: {
            googleCalendarId: calendarId.trim() || "primary",
            conflictStrategy,
            autoCreateGoogleMeet: autoMeet,
          },
        }),
      });
      await Promise.all([refreshProfile(), loadMeta()]);
      toast.success("Preferensi Google Calendar disimpan.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan preferensi.");
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await apiFetch<SyncSummary>("/api/v1/integrations/google/sync", {
        method: "POST",
        body: JSON.stringify({
          calendarId: calendarId.trim() || "primary",
          direction,
          daysAhead: 30,
          daysBack: 7,
          createMeetForNew: autoMeet,
        }),
      });
      setLastResult(res);
      await loadMeta();
      toast.success(
        `Sinkronisasi selesai: ${res.imported} diimpor, ${res.exported} diekspor, ${res.updatedFromGoogle} diperbarui.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sinkronisasi gagal.");
    } finally {
      setSyncing(false);
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm("Putuskan koneksi Google Calendar dan cabut token OAuth?")) return;
    setDisconnecting(true);
    try {
      await apiFetch("/api/v1/integrations/google/disconnect", {
        method: "DELETE",
      });
      await loadMeta();
      toast.success("Koneksi Google Calendar diputuskan.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memutuskan koneksi.");
    } finally {
      setDisconnecting(false);
    }
  };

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
        title="Google Calendar & Google Meet"
        description="Sinkronisasi jadwal dua arah melalui Google OAuth 2.0 dengan token terenkripsi AES-256-GCM di server."
        actions={
          meta ? (
            <Badge variant={meta.configuredOnServer ? "success" : "danger"}>
              {meta.configuredOnServer ? "OAuth Siap di Server" : "Env OAuth Belum Lengkap"}
            </Badge>
          ) : null
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-indigo-600" />
            Status Koneksi Akun Google
          </CardTitle>
          <CardDescription>
            {meta?.connected
              ? `Terhubung sebagai ${meta.email || "Akun Google"}`
              : "Belum ada akun Google yang terhubung."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {meta?.lastSyncedAt && (
            <p className="text-xs text-slate-500">
              Terakhir disinkronkan:{" "}
              <strong className="text-slate-800">
                {formatIndonesianDateTime(meta.lastSyncedAt, tz)}
              </strong>
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={handleConnect} loading={connecting}>
              <Link2 className="h-4 w-4" />
              {meta?.connected ? "Hubungkan Ulang Akun Google" : "Hubungkan Akun Google"}
            </Button>
            {meta?.connected && (
              <Button
                variant="outline"
                className="text-red-600 hover:bg-red-50"
                loading={disconnecting}
                onClick={handleDisconnect}
              >
                <Unlink className="h-4 w-4" />
                Putuskan Koneksi
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Preferensi Sinkronisasi &amp; Google Meet</CardTitle>
          <CardDescription>
            Atur kalender target, strategi penanganan konflik, dan pembuatan link Google Meet opsional.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Google Calendar ID</Label>
              <Input
                value={calendarId}
                onChange={(e) => setCalendarId(e.target.value)}
                placeholder="primary"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Strategi Konflik</Label>
              <NativeSelect
                value={conflictStrategy}
                onChange={(e) =>
                  setConflictStrategy(
                    e.target.value as "newest_wins" | "teman_wins" | "google_wins" | "manual"
                  )
                }
              >
                <option value="newest_wins">Perubahan terbaru menang</option>
                <option value="teman_wins">Prioritaskan TEMAN</option>
                <option value="google_wins">Prioritaskan Google Calendar</option>
                <option value="manual">Tandai konflik (manual)</option>
              </NativeSelect>
            </div>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5">
            <div>
              <p className="text-sm font-medium text-slate-900">
                Buat Google Meet otomatis (Opsional)
              </p>
              <p className="text-xs text-slate-500">
                Meminta link konferensi Google Meet saat mengekspor aktivitas baru ke Google Calendar.
              </p>
            </div>
            <Switch checked={autoMeet} onCheckedChange={setAutoMeet} />
          </div>
          <Button variant="secondary" onClick={handleSavePrefs}>
            Simpan Preferensi
          </Button>
        </CardContent>
      </Card>

      {meta?.connected && (
        <Card>
          <CardHeader>
            <CardTitle>Jalankan Sinkronisasi Manual</CardTitle>
            <CardDescription>
              Sinkronisasi 7 hari ke belakang hingga 30 hari ke depan tanpa duplikasi event.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <NativeSelect
                value={direction}
                onChange={(e) =>
                  setDirection(e.target.value as "both" | "import" | "export")
                }
                className="w-52"
              >
                <option value="both">Dua arah (Import &amp; Export)</option>
                <option value="import">Import dari Google saja</option>
                <option value="export">Export ke Google saja</option>
              </NativeSelect>
              <Button loading={syncing} onClick={handleSync}>
                <RefreshCw className="h-4 w-4" />
                Sinkronkan Sekarang
              </Button>
            </div>

            {lastResult && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                  <p className="text-emerald-700">Diimpor</p>
                  <p className="text-lg font-bold text-emerald-900 tabular-nums">
                    {lastResult.imported}
                  </p>
                </div>
                <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3">
                  <p className="text-indigo-700">Diekspor</p>
                  <p className="text-lg font-bold text-indigo-900 tabular-nums">
                    {lastResult.exported}
                  </p>
                </div>
                <div className="rounded-xl bg-sky-50 border border-sky-200 p-3">
                  <p className="text-sky-700">Diperbarui</p>
                  <p className="text-lg font-bold text-sky-900 tabular-nums">
                    {lastResult.updatedFromGoogle}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                  <p className="text-amber-700">Konflik</p>
                  <p className="text-lg font-bold text-amber-900 tabular-nums">
                    {lastResult.conflicts}
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
