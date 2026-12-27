"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, AlertTriangle, CheckCircle2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { PageHeader } from "@/components/ui/empty-state";
import { apiFetch } from "@/lib/api/client";
import { DEFAULT_TIMEZONE, TIMEZONE_OPTIONS } from "@/lib/constants";

export default function ProfileSettingsPage() {
  const router = useRouter();
  const { firebaseUser, profile, usage, quotas, refreshProfile, signOut } = useAuth();

  const [name, setName] = React.useState("");
  const [phoneNumber, setPhoneNumber] = React.useState("");
  const [timezone, setTimezone] = React.useState<string>(DEFAULT_TIMEZONE);
  const [saving, setSaving] = React.useState(false);

  const [deleteConfirmText, setDeleteConfirmText] = React.useState("");
  const [deleting, setDeleting] = React.useState(false);

  React.useEffect(() => {
    if (profile) {
      setName(profile.name || "");
      setPhoneNumber(profile.phoneNumber || "");
      setTimezone(profile.timezone || DEFAULT_TIMEZONE);
    }
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/v1/users/me", {
        method: "PATCH",
        body: JSON.stringify({
          name: name.trim(),
          phoneNumber: phoneNumber.trim() || null,
          timezone,
        }),
      });
      await refreshProfile();
      toast.success("Profil berhasil disimpan.");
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
        description="Kelola informasi dasar, zona waktu default, dan keamanan akun Anda."
      />

      <Card>
        <CardHeader>
          <CardTitle>Informasi Profil</CardTitle>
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
                <Label htmlFor="pf-tz">Zona Waktu Default</Label>
                <NativeSelect
                  id="pf-tz"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                >
                  {TIMEZONE_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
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
