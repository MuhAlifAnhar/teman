"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BellRing,
  CheckCircle2,
  Laptop,
  Send,
  ShieldAlert,
  Smartphone,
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
import { Switch } from "@/components/ui/switch";
import { apiFetch } from "@/lib/api/client";
import { DEFAULT_NOTIFICATION_SETTINGS, NOTIFICATION_CATEGORY_META } from "@/lib/constants";
import { formatIndonesianDateTime } from "@/lib/datetime";
import {
  detectDeviceMetadata,
  getOrCreateClientDeviceId,
  isPushSupportedOnBrowser,
  isWebPushEnvConfigured,
  requestPermissionAndGetFcmToken,
  revokeCurrentFcmToken,
} from "@/lib/firebase/messaging-client";
import type { NotificationSettings, UserDevicePublic } from "@/lib/types";

type BrowserPushStatus =
  | "checking"
  | "not_supported"
  | "permission_denied"
  | "permission_granted_registered"
  | "permission_granted_unregistered"
  | "device_not_registered";

export default function NotificationSettingsPage() {
  const { profile, preferences, refreshProfile } = useAuth();
  const tz = preferences?.timezone || profile?.timezone || "Asia/Makassar";

  const [settings, setSettings] = React.useState<NotificationSettings>({
    ...DEFAULT_NOTIFICATION_SETTINGS,
    updatedAt: "",
  });
  const [devices, setDevices] = React.useState<UserDevicePublic[]>([]);
  const [currentDeviceId, setCurrentDeviceId] = React.useState("");
  const [pushStatus, setPushStatus] = React.useState<BrowserPushStatus>("checking");
  const [vapidConfigured] = React.useState(() => isWebPushEnvConfigured());
  const [loading, setLoading] = React.useState(true);
  const [enabling, setEnabling] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [testing, setTesting] = React.useState(false);

  const evaluateBrowserStatus = React.useCallback(
    async (deviceList: UserDevicePublic[], devId: string) => {
      const supported = await isPushSupportedOnBrowser();
      if (!supported) {
        setPushStatus("not_supported");
        return;
      }
      const perm = typeof Notification !== "undefined" ? Notification.permission : "default";
      if (perm === "denied") {
        setPushStatus("permission_denied");
        return;
      }
      const registered = deviceList.some((d) => d.deviceId === devId && d.isActive);
      if (perm === "granted") {
        setPushStatus(
          registered
            ? "permission_granted_registered"
            : "permission_granted_unregistered"
        );
      } else {
        setPushStatus("device_not_registered");
      }
    },
    []
  );

  const loadAll = React.useCallback(async () => {
    try {
      setLoading(true);
      const devId = getOrCreateClientDeviceId();
      setCurrentDeviceId(devId);
      const [prefRes, devRes] = await Promise.all([
        apiFetch<{ settings: NotificationSettings }>(
          "/api/v1/notifications/preferences"
        ),
        apiFetch<{ items: UserDevicePublic[] }>("/api/v1/devices"),
      ]);
      setSettings(prefRes.settings);
      setDevices(devRes.items);
      await evaluateBrowserStatus(devRes.items, devId);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal memuat pengaturan notifikasi."
      );
    } finally {
      setLoading(false);
    }
  }, [evaluateBrowserStatus]);

  React.useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Penting sesuai Addendum PRD: Permission HANYA diminta saat pengguna menekan tombol ini.
  const handleEnablePushOnThisDevice = async () => {
    setEnabling(true);
    try {
      const { permission, token } = await requestPermissionAndGetFcmToken();
      if (permission === "denied") {
        setPushStatus("permission_denied");
        toast.error(
          "Izin notifikasi ditolak browser. Aktifkan kembali dari pengaturan situs browser Anda."
        );
        return;
      }
      if (!token) {
        toast.warning("Izin belum diberikan oleh browser.");
        return;
      }

      const meta = detectDeviceMetadata();
      const devId = getOrCreateClientDeviceId();
      await apiFetch("/api/v1/devices", {
        method: "POST",
        body: JSON.stringify({
          deviceId: devId,
          fcmToken: token,
          platform: meta.platform,
          browser: meta.browser,
          deviceName: meta.deviceName,
          notificationPermission: "granted",
        }),
      });

      await apiFetch("/api/v1/notifications/preferences", {
        method: "PATCH",
        body: JSON.stringify({ pushEnabled: true }),
      });

      toast.success("Notifikasi perangkat ini berhasil diaktifkan & didaftarkan!");
      await Promise.all([loadAll(), refreshProfile()]);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Gagal mengaktifkan push notification."
      );
    } finally {
      setEnabling(false);
    }
  };

  const handleSavePreferences = async () => {
    setSaving(true);
    try {
      await apiFetch("/api/v1/notifications/preferences", {
        method: "PATCH",
        body: JSON.stringify({
          pushEnabled: settings.pushEnabled,
          whatsappEnabled: settings.whatsappEnabled,
          dailyBriefingEnabled: settings.dailyBriefingEnabled,
          activityReminderEnabled: settings.activityReminderEnabled,
          deadlineReminderEnabled: settings.deadlineReminderEnabled,
          preparationReminderEnabled: settings.preparationReminderEnabled,
          projectUpdateEnabled: settings.projectUpdateEnabled,
          scheduleConflictEnabled: settings.scheduleConflictEnabled,
          systemNotificationEnabled: settings.systemNotificationEnabled,
          quietHoursEnabled: settings.quietHoursEnabled,
          quietHoursStart: settings.quietHoursStart,
          quietHoursEnd: settings.quietHoursEnd,
        }),
      });
      await refreshProfile();
      toast.success("Preferensi notifikasi berhasil disimpan.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan preferensi.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleDevice = async (device: UserDevicePublic, nextActive: boolean) => {
    try {
      await apiFetch(`/api/v1/devices/${device.deviceId}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: nextActive }),
      });
      const updated = devices.map((d) =>
        d.deviceId === device.deviceId ? { ...d, isActive: nextActive } : d
      );
      setDevices(updated);
      await evaluateBrowserStatus(updated, currentDeviceId);
      toast.success(
        nextActive
          ? `${device.deviceName} diaktifkan.`
          : `${device.deviceName} dinonaktifkan.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui perangkat.");
    }
  };

  const handleDeleteDevice = async (device: UserDevicePublic) => {
    if (!window.confirm(`Hapus perangkat "${device.deviceName}" dari daftar notifikasi?`)) {
      return;
    }
    try {
      await apiFetch(`/api/v1/devices/${device.deviceId}`, { method: "DELETE" });
      if (device.deviceId === currentDeviceId) {
        await revokeCurrentFcmToken();
      }
      const next = devices.filter((d) => d.deviceId !== device.deviceId);
      setDevices(next);
      await evaluateBrowserStatus(next, currentDeviceId);
      toast.success("Perangkat dihapus.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus perangkat.");
    }
  };

  const handleTestPush = async (deviceId?: string) => {
    setTesting(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        result: { sentCount: number; failedCount: number; invalidTokenCount: number };
      }>("/api/v1/notifications/test-push", {
        method: "POST",
        body: JSON.stringify({ deviceId }),
      });
      toast.success(
        `Test notification dikirim ke ${res.result.sentCount} perangkat aktif!`
      );
      loadAll();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengirim test notification."
      );
    } finally {
      setTesting(false);
    }
  };

  const statusBadge = () => {
    switch (pushStatus) {
      case "permission_granted_registered":
        return <Badge variant="success">Permission Granted · Perangkat Aktif</Badge>;
      case "permission_granted_unregistered":
        return <Badge variant="warning">Permission Granted · Device Not Registered</Badge>;
      case "permission_denied":
        return <Badge variant="danger">Permission Denied</Badge>;
      case "not_supported":
        return <Badge variant="secondary">Not Supported</Badge>;
      case "device_not_registered":
        return <Badge variant="outline">Device Not Registered</Badge>;
      default:
        return <Badge variant="outline">Memeriksa…</Badge>;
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
        title="Notifikasi & Push Perangkat"
        description="Kelola izin Web Push (FCM), WhatsApp, kategori pengingat, jam tenang, dan perangkat aktif."
        actions={
          <Button loading={saving} onClick={handleSavePreferences} disabled={loading}>
            Simpan Preferensi
          </Button>
        }
      />

      {/* Permission Explanation & Activation Card */}
      <Card className="border-blue-200/80 bg-gradient-to-br from-blue-50/70 to-white">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <BellRing className="h-5 w-5 text-blue-600" />
              Status Push Notification Perangkat Ini
            </CardTitle>
            {statusBadge()}
          </div>
          <CardDescription>
            Dengan push notification, TEMAN dapat mengingatkan jadwal, deadline, dan
            checklist persiapan langsung di HP atau laptop Anda — bahkan ketika aplikasi
            tidak sedang dibuka (selama browser &amp; OS mendukung push).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {!vapidConfigured && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Environment variable{" "}
                <code className="bg-amber-100 px-1 rounded">
                  NEXT_PUBLIC_FIREBASE_VAPID_KEY
                </code>{" "}
                belum diisi. Tambahkan Web Push Certificate dari Firebase Console agar
                registrasi token FCM dapat berjalan.
              </span>
            </div>
          )}

          {pushStatus === "permission_denied" && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
              Izin notifikasi saat ini diblokir oleh browser Anda. Buka pengaturan situs
              browser (ikon gembok di address bar) dan ubah izin Notifications menjadi{" "}
              <strong>Allow</strong>, lalu muat ulang halaman ini.
            </p>
          )}

          {pushStatus === "not_supported" && (
            <p className="text-xs text-slate-600 bg-slate-100 rounded-xl p-3">
              Browser ini tidak mendukung Firebase Cloud Messaging Web Push. Pada iOS,
              pasang TEMAN ke layar utama melalui Safari (iOS 16.4+) terlebih dahulu.
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              onClick={handleEnablePushOnThisDevice}
              loading={enabling}
              disabled={pushStatus === "not_supported" || !vapidConfigured}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              <CheckCircle2 className="h-4 w-4" />
              {pushStatus === "permission_granted_registered"
                ? "Perbarui Token Perangkat Ini"
                : "Aktifkan Notifikasi"}
            </Button>
            <Button
              variant="outline"
              loading={testing}
              disabled={devices.filter((d) => d.isActive).length === 0}
              onClick={() => handleTestPush()}
            >
              <Send className="h-4 w-4" />
              Test Notification
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Channels */}
      <Card>
        <CardHeader>
          <CardTitle>Kanal Utama</CardTitle>
          <CardDescription>
            Pilih kanal pengiriman pengingat otomatis untuk akun Anda.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">Push Notification (FCM Web)</p>
              <p className="text-xs text-slate-500">
                Kirim ke seluruh perangkat aktif milik Anda.
              </p>
            </div>
            <Switch
              checked={settings.pushEnabled}
              onCheckedChange={(v) => setSettings((s) => ({ ...s, pushEnabled: v }))}
            />
          </div>
          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">WhatsApp Notification (ApiWa)</p>
              <p className="text-xs text-slate-500">
                Kirim pengingat ke nomor WhatsApp yang terhubung di{" "}
                <Link href="/settings/whatsapp" className="text-indigo-600 hover:underline">
                  Pengaturan WhatsApp
                </Link>
                .
              </p>
            </div>
            <Switch
              checked={settings.whatsappEnabled}
              onCheckedChange={(v) => setSettings((s) => ({ ...s, whatsappEnabled: v }))}
            />
          </div>
        </CardContent>
      </Card>

      {/* Categories */}
      <Card>
        <CardHeader>
          <CardTitle>Kategori Notifikasi</CardTitle>
          <CardDescription>
            Atur jenis notifikasi yang ingin Anda terima.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {(
            [
              ["activityReminderEnabled", NOTIFICATION_CATEGORY_META.activity_reminder],
              ["deadlineReminderEnabled", NOTIFICATION_CATEGORY_META.deadline_reminder],
              ["preparationReminderEnabled", NOTIFICATION_CATEGORY_META.preparation_reminder],
              ["dailyBriefingEnabled", NOTIFICATION_CATEGORY_META.daily_briefing],
              ["projectUpdateEnabled", NOTIFICATION_CATEGORY_META.project_update],
              ["scheduleConflictEnabled", NOTIFICATION_CATEGORY_META.schedule_conflict],
              ["systemNotificationEnabled", NOTIFICATION_CATEGORY_META.system_notification],
            ] as const
          ).map(([field, meta]) => (
            <div
              key={field}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 px-4 py-3"
            >
              <div>
                <p className="text-sm font-medium text-slate-900">{meta.label}</p>
                <p className="text-xs text-slate-500">{meta.description}</p>
              </div>
              <Switch
                checked={settings[field]}
                onCheckedChange={(v) => setSettings((s) => ({ ...s, [field]: v }))}
              />
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Quiet Hours */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle>Jam Tenang (Quiet Hours)</CardTitle>
              <CardDescription>
                Tunda pengingat pada jam istirahat Anda ({tz}).
              </CardDescription>
            </div>
            <Switch
              checked={settings.quietHoursEnabled}
              onCheckedChange={(v) =>
                setSettings((s) => ({ ...s, quietHoursEnabled: v }))
              }
            />
          </div>
        </CardHeader>
        {settings.quietHoursEnabled && (
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Mulai Jam Tenang</Label>
              <Input
                type="time"
                value={settings.quietHoursStart}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, quietHoursStart: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Selesai Jam Tenang</Label>
              <Input
                type="time"
                value={settings.quietHoursEnd}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, quietHoursEnd: e.target.value }))
                }
              />
            </div>
          </CardContent>
        )}
      </Card>

      {/* Active Devices (Multi-device) */}
      <Card>
        <CardHeader>
          <CardTitle>Daftar Perangkat Aktif ({devices.length})</CardTitle>
          <CardDescription>
            Satu akun dapat mendaftarkan banyak perangkat (HP Android, Laptop, Tablet).
            Token tidak valid dibersihkan otomatis saat pengiriman gagal.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {devices.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              Belum ada perangkat terdaftar. Tekan &ldquo;Aktifkan Notifikasi&rdquo; di atas untuk mendaftarkan perangkat ini.
            </p>
          ) : (
            devices.map((dev) => {
              const isCurrent = dev.deviceId === currentDeviceId;
              const isMobile = /android|ios|ipad/i.test(dev.platform);
              return (
                <div
                  key={dev.deviceId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 p-3.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                      {isMobile ? (
                        <Smartphone className="h-4.5 w-4.5" />
                      ) : (
                        <Laptop className="h-4.5 w-4.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {dev.deviceName}
                        </p>
                        {isCurrent && <Badge variant="default">Perangkat ini</Badge>}
                        <Badge variant={dev.isActive ? "success" : "secondary"}>
                          {dev.isActive ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {dev.browser} · {dev.platform} · Token {dev.tokenPreview} · Aktif{" "}
                        {formatIndonesianDateTime(dev.lastSeenAt, tz)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Switch
                      checked={dev.isActive}
                      onCheckedChange={(val) => handleToggleDevice(dev, val)}
                    />
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="Kirim uji ke perangkat ini"
                      disabled={!dev.isActive || testing}
                      onClick={() => handleTestPush(dev.deviceId)}
                    >
                      <Send className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-slate-400 hover:text-red-600"
                      onClick={() => handleDeleteDevice(dev)}
                      title="Hapus perangkat"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
