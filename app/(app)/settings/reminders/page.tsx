"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { PageHeader } from "@/components/ui/empty-state";
import { Switch } from "@/components/ui/switch";
import { apiFetch } from "@/lib/api/client";
import { DEFAULT_QUIET_HOURS, DEFAULT_REMINDER_OFFSETS } from "@/lib/constants";
import { formatOffsetLabel } from "@/lib/datetime";
import type { QuietHoursConfig, ReminderOffsetConfig } from "@/lib/types";

export default function ReminderSettingsPage() {
  const { preferences, refreshProfile } = useAuth();
  const [offsets, setOffsets] = React.useState<ReminderOffsetConfig[]>(DEFAULT_REMINDER_OFFSETS);
  const [quietHours, setQuietHours] = React.useState<QuietHoursConfig>(DEFAULT_QUIET_HOURS);
  const [whatsappEnabled, setWhatsappEnabled] = React.useState(false);
  const [pushEnabled, setPushEnabled] = React.useState(false);

  const [customValue, setCustomValue] = React.useState("24");
  const [customUnit, setCustomUnit] = React.useState<"minutes" | "hours" | "days">("hours");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (preferences) {
      setOffsets(
        preferences.defaultReminderOffsets?.length > 0
          ? preferences.defaultReminderOffsets
          : DEFAULT_REMINDER_OFFSETS
      );
      setQuietHours(preferences.quietHours ?? DEFAULT_QUIET_HOURS);
      setWhatsappEnabled(Boolean(preferences.whatsappEnabled));
      setPushEnabled(Boolean(preferences.pushEnabled));
    }
  }, [preferences]);

  const handleAddCustom = () => {
    const num = Number(customValue);
    if (!Number.isFinite(num) || num <= 0) {
      toast.error("Masukkan angka interval yang valid.");
      return;
    }
    const factor = customUnit === "days" ? 1440 : customUnit === "hours" ? 60 : 1;
    const offsetMinutes = Math.round(num * factor);
    if (offsetMinutes > 60 * 24 * 60) {
      toast.error("Interval maksimal 60 hari.");
      return;
    }
    if (offsets.some((o) => Math.round(o.offsetMinutes) === offsetMinutes)) {
      toast.warning(
        `Interval ${formatOffsetLabel(offsetMinutes)} sudah ada (contoh: 1 hari dan 24 jam memiliki waktu yang sama dan otomatis dideduplikasi).`
      );
      return;
    }
    const newItem: ReminderOffsetConfig = {
      id: `custom-${offsetMinutes}`,
      label: `${formatOffsetLabel(offsetMinutes)} (Kustom)`,
      offsetMinutes,
      enabled: true,
      isDefault: false,
      channels: ["whatsapp"],
    };
    setOffsets((prev) =>
      [...prev, newItem].sort((a, b) => b.offsetMinutes - a.offsetMinutes)
    );
    toast.success(`Interval ${formatOffsetLabel(offsetMinutes)} ditambahkan.`);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiFetch("/api/v1/users/me", {
        method: "PATCH",
        body: JSON.stringify({
          preferences: {
            defaultReminderOffsets: offsets,
            quietHours,
            whatsappEnabled,
            pushEnabled,
          },
        }),
      });
      await refreshProfile();
      toast.success("Konfigurasi pengingat berhasil disimpan.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan pengaturan.");
    } finally {
      setSaving(false);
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
        title="Pengaturan Pengingat"
        description="Atur interval otomatis sebelum aktivitas dimulai. Sistem mencegah duplikasi waktu (mis. 1 hari = 24 jam)."
        actions={
          <Button loading={saving} onClick={handleSave}>
            Simpan Pengaturan
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Kanal Notifikasi</CardTitle>
          <CardDescription>
            Aktifkan WhatsApp ApiWa dan/atau Web Push Notification (FCM) ke perangkat Anda.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">WhatsApp Notification</p>
              <p className="text-xs text-slate-500">
                Kirim pengingat otomatis melalui ApiWa ke nomor terdaftar Anda.
              </p>
            </div>
            <Switch checked={whatsappEnabled} onCheckedChange={setWhatsappEnabled} />
          </div>
          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">Web Push Notification (FCM)</p>
              <p className="text-xs text-slate-500">
                Kirim langsung ke browser/HP terdaftar. Atur perangkat &amp; kategori di{" "}
                <Link href="/settings/notifications" className="text-indigo-600 hover:underline">
                  Pengaturan Notifikasi
                </Link>
                .
              </p>
            </div>
            <Switch checked={pushEnabled} onCheckedChange={setPushEnabled} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Interval Pengingat Sebelum Aktivitas</CardTitle>
          <CardDescription>
            Aktifkan/nonaktifkan interval default atau tambahkan interval kustom.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            {offsets.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">{item.label}</p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {item.offsetMinutes} menit sebelum aktivitas dimulai
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Switch
                    checked={item.enabled}
                    onCheckedChange={(val) =>
                      setOffsets((prev) =>
                        prev.map((o) =>
                          o.id === item.id ? { ...o, enabled: val } : o
                        )
                      )
                    }
                  />
                  {!item.isDefault && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-slate-400 hover:text-red-600"
                      onClick={() =>
                        setOffsets((prev) => prev.filter((o) => o.id !== item.id))
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
            <Label>Tambah Interval Kustom</Label>
            <div className="flex flex-wrap gap-2">
              <Input
                type="number"
                min={1}
                className="w-28"
                value={customValue}
                onChange={(e) => setCustomValue(e.target.value)}
              />
              <NativeSelect
                className="w-36"
                value={customUnit}
                onChange={(e) =>
                  setCustomUnit(e.target.value as "minutes" | "hours" | "days")
                }
              >
                <option value="minutes">Menit</option>
                <option value="hours">Jam</option>
                <option value="days">Hari</option>
              </NativeSelect>
              <Button type="button" variant="secondary" onClick={handleAddCustom}>
                <Plus className="h-4 w-4" />
                Tambahkan
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle>Jam Tenang (Quiet Hours)</CardTitle>
              <CardDescription>
                Tunda atau lewati pengingat selama jam istirahat Anda.
              </CardDescription>
            </div>
            <Switch
              checked={quietHours.enabled}
              onCheckedChange={(v) => setQuietHours((p) => ({ ...p, enabled: v }))}
            />
          </div>
        </CardHeader>
        {quietHours.enabled && (
          <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>Mulai</Label>
              <Input
                type="time"
                value={quietHours.start}
                onChange={(e) =>
                  setQuietHours((p) => ({ ...p, start: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Selesai</Label>
              <Input
                type="time"
                value={quietHours.end}
                onChange={(e) =>
                  setQuietHours((p) => ({ ...p, end: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Perilaku</Label>
              <NativeSelect
                value={quietHours.behavior}
                onChange={(e) =>
                  setQuietHours((p) => ({
                    ...p,
                    behavior: e.target.value as "defer" | "skip",
                  }))
                }
              >
                <option value="defer">Tunda hingga selesai jam tenang</option>
                <option value="skip">Lewati pengingat</option>
              </NativeSelect>
            </div>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
