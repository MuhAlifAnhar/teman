"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Info, Send, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/ui/empty-state";
import { apiFetch } from "@/lib/api/client";
import type { IntegrationSummary } from "@/lib/types";

export default function WhatsAppSettingsPage() {
  const { profile, preferences, refreshProfile } = useAuth();
  const [summary, setSummary] = React.useState<IntegrationSummary["whatsapp"] | null>(null);

  const [phoneNumber, setPhoneNumber] = React.useState("");
  const [groupId, setGroupId] = React.useState("");
  const [enabled, setEnabled] = React.useState(true);
  const [verifyWithApi, setVerifyWithApi] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  const [checkPhone, setCheckPhone] = React.useState("");
  const [checking, setChecking] = React.useState(false);
  const [checkResult, setCheckResult] = React.useState<string | null>(null);

  const [testMessage, setTestMessage] = React.useState("");
  const [testMediaUrl, setTestMediaUrl] = React.useState("");
  const [testToGroup, setTestToGroup] = React.useState(false);
  const [testing, setTesting] = React.useState(false);

  const loadSummary = React.useCallback(async () => {
    try {
      const res = await apiFetch<IntegrationSummary>("/api/v1/integrations");
      setSummary(res.whatsapp);
    } catch {
      // handled gracefully
    }
  }, []);

  React.useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  React.useEffect(() => {
    if (profile) {
      setPhoneNumber(profile.phoneNumber || "");
      setCheckPhone(profile.phoneNumber || "");
    }
    if (preferences) {
      setEnabled(Boolean(preferences.whatsappEnabled));
      setGroupId(preferences.whatsappGroupId || "");
    }
  }, [profile, preferences]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{
        verified: boolean;
        checkWarning?: string | null;
      }>("/api/v1/integrations/whatsapp/connect", {
        method: "POST",
        body: JSON.stringify({
          phoneNumber: phoneNumber.trim(),
          groupId: groupId.trim() || null,
          enabled,
          verifyWithApi,
        }),
      });
      await Promise.all([refreshProfile(), loadSummary()]);
      if (res.checkWarning) {
        toast.warning(`Nomor tersimpan. ${res.checkWarning}`);
      } else {
        toast.success(
          res.verified
            ? "Nomor WhatsApp berhasil diverifikasi dan terhubung!"
            : "Nomor WhatsApp berhasil disimpan."
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan konfigurasi WhatsApp.");
    } finally {
      setSaving(false);
    }
  };

  const handleCheckNumber = async () => {
    if (!checkPhone.trim()) return;
    setChecking(true);
    setCheckResult(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        phoneNumber: string;
        providerResponse: Record<string, unknown>;
        errorMessage: string | null;
      }>("/api/v1/integrations/whatsapp/check-number", {
        method: "POST",
        body: JSON.stringify({ phoneNumber: checkPhone.trim() }),
      });
      setCheckResult(
        JSON.stringify(
          {
            nomor: res.phoneNumber,
            status: res.ok ? "Aktif / Valid" : "Gagal",
            error: res.errorMessage,
            response: res.providerResponse,
          },
          null,
          2
        )
      );
      if (res.ok) toast.success("Pengecekan nomor berhasil.");
      else toast.warning(res.errorMessage || "Nomor belum terkonfirmasi.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memeriksa nomor.");
    } finally {
      setChecking(false);
    }
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setTesting(true);
    try {
      await apiFetch("/api/v1/integrations/whatsapp/test", {
        method: "POST",
        body: JSON.stringify({
          phoneNumber: !testToGroup ? phoneNumber.trim() || undefined : undefined,
          groupId: testToGroup ? groupId.trim() || undefined : undefined,
          mediaUrl: testMediaUrl.trim() || undefined,
          message: testMessage.trim() || undefined,
        }),
      });
      toast.success("Pesan uji WhatsApp berhasil dikirim!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengirim pesan uji.");
    } finally {
      setTesting(false);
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
        title="Integrasi WhatsApp (ApiWa)"
        description="Konfigurasi pengiriman pengingat otomatis melalui endpoint backend aman."
        actions={
          summary ? (
            <Badge variant={summary.configuredOnServer ? "success" : "danger"}>
              {summary.configuredOnServer ? "ApiWa Siap di Server" : "Env ApiWa Belum Diisi"}
            </Badge>
          ) : null
        }
      />

      <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 flex items-start gap-2.5 text-xs text-sky-900">
        <Info className="h-4 w-4 text-sky-600 mt-0.5 shrink-0" />
        <p>
          <strong>Catatan teknis:</strong> Integrasi ApiWa saat ini mendukung pesan keluar
          (outbound reminder personal, media, grup, dan cek nomor). Chatbot inbound dua arah
          memerlukan webhook resmi dari penyedia ApiWa. API key selalu tersimpan aman di
          environment variable server.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Hubungkan Nomor WhatsApp</CardTitle>
          <CardDescription>
            Nomor otomatis dinormalisasi ke format internasional (contoh: 0812xxx → 62812xxx).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleConnect} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="wa-phone">Nomor WhatsApp Personal</Label>
              <Input
                id="wa-phone"
                required
                placeholder="0812xxxxxxxx"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wa-group">Group ID WhatsApp (Opsional)</Label>
              <Input
                id="wa-group"
                placeholder="Untuk pengiriman pengingat ke grup tertentu"
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
              />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex items-center gap-2.5">
                <Switch checked={enabled} onCheckedChange={setEnabled} />
                <span className="text-xs font-medium text-slate-700">
                  Aktifkan pengingat WhatsApp
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Switch checked={verifyWithApi} onCheckedChange={setVerifyWithApi} />
                <span className="text-xs font-medium text-slate-700">
                  Verifikasi via cekWhatsappNumber
                </span>
              </div>
            </div>
            <Button type="submit" loading={saving}>
              <CheckCircle2 className="h-4 w-4" />
              Simpan &amp; Hubungkan
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Periksa Nomor WhatsApp</CardTitle>
          <CardDescription>
            Menggunakan endpoint <code className="text-xs bg-slate-100 px-1 rounded">/ApiWa/cekWhatsappNumber</code>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input
              placeholder="0812xxxxxxxx"
              value={checkPhone}
              onChange={(e) => setCheckPhone(e.target.value)}
            />
            <Button type="button" variant="secondary" loading={checking} onClick={handleCheckNumber}>
              <ShieldCheck className="h-4 w-4" />
              Cek Nomor
            </Button>
          </div>
          {checkResult && (
            <pre className="rounded-xl bg-slate-900 text-slate-100 p-3 text-[11px] overflow-x-auto">
              {checkResult}
            </pre>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Kirim Pesan Uji</CardTitle>
          <CardDescription>
            Uji pengiriman pesan personal, grup, atau media gambar melalui ApiWa.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSendTest} className="space-y-3.5">
            <div className="flex items-center gap-2.5">
              <Switch checked={testToGroup} onCheckedChange={setTestToGroup} />
              <span className="text-xs text-slate-700">
                Kirim ke Group ID ({groupId || "belum diisi"})
              </span>
            </div>
            <div className="space-y-1.5">
              <Label>Pesan (kosongkan untuk template otomatis)</Label>
              <Textarea
                rows={3}
                placeholder="Pesan uji dari TEMAN..."
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>URL Gambar Media (Opsional)</Label>
              <Input
                type="url"
                placeholder="https://example.com/gambar.png"
                value={testMediaUrl}
                onChange={(e) => setTestMediaUrl(e.target.value)}
              />
            </div>
            <Button type="submit" loading={testing}>
              <Send className="h-4 w-4" />
              Kirim Pesan Uji
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
