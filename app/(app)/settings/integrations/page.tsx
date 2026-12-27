"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays, MessageCircle, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/empty-state";
import { apiFetch } from "@/lib/api/client";
import type { IntegrationSummary } from "@/lib/types";

export default function IntegrationsOverviewPage() {
  const [data, setData] = React.useState<IntegrationSummary | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    apiFetch<IntegrationSummary>("/api/v1/integrations")
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5 max-w-4xl">
      <Link
        href="/settings"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Kembali ke Pengaturan
      </Link>

      <PageHeader
        title="Ringkasan Integrasi"
        description="Status kesiapan layanan server dan koneksi akun Anda."
      />

      {loading ? (
        <div className="flex justify-center py-14">
          <div className="h-7 w-7 rounded-full border-2 border-indigo-200 border-t-indigo-600 animate-spin" />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="flex flex-col">
            <CardHeader>
              <MessageCircle className="h-6 w-6 text-emerald-600 mb-1" />
              <CardTitle>WhatsApp (ApiWa)</CardTitle>
              <CardDescription>Pengingat outbound otomatis</CardDescription>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col justify-between gap-4 text-xs">
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Server ENV</span>
                  <Badge variant={data?.whatsapp.configuredOnServer ? "success" : "danger"}>
                    {data?.whatsapp.configuredOnServer ? "Siap" : "Belum Diisi"}
                  </Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Akun</span>
                  <Badge variant={data?.whatsapp.connected ? "success" : "secondary"}>
                    {data?.whatsapp.connected ? "Terhubung" : "Belum"}
                  </Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Inbound Webhook</span>
                  <Badge variant="outline">Belum tersedia</Badge>
                </div>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href="/settings/whatsapp">Kelola WhatsApp</Link>
              </Button>
            </CardContent>
          </Card>

          <Card className="flex flex-col">
            <CardHeader>
              <CalendarDays className="h-6 w-6 text-indigo-600 mb-1" />
              <CardTitle>Google Calendar</CardTitle>
              <CardDescription>Sinkronisasi 2 arah &amp; Meet</CardDescription>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col justify-between gap-4 text-xs">
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Server OAuth</span>
                  <Badge
                    variant={data?.googleCalendar.configuredOnServer ? "success" : "danger"}
                  >
                    {data?.googleCalendar.configuredOnServer ? "Siap" : "Belum Diisi"}
                  </Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Akun</span>
                  <Badge variant={data?.googleCalendar.connected ? "success" : "secondary"}>
                    {data?.googleCalendar.connected ? "Terhubung" : "Belum"}
                  </Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Auto Meet</span>
                  <Badge variant="outline">
                    {data?.googleCalendar.autoCreateGoogleMeet ? "Aktif" : "Opsional"}
                  </Badge>
                </div>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href="/settings/google-calendar">Kelola Google</Link>
              </Button>
            </CardContent>
          </Card>

          <Card className="flex flex-col">
            <CardHeader>
              <Sparkles className="h-6 w-6 text-violet-600 mb-1" />
              <CardTitle>Hugging Face AI</CardTitle>
              <CardDescription>Ekstraksi jadwal &amp; checklist</CardDescription>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col justify-between gap-4 text-xs">
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Server Token</span>
                  <Badge variant={data?.ai.configuredOnServer ? "success" : "danger"}>
                    {data?.ai.configuredOnServer ? "Siap" : "Belum Diisi"}
                  </Badge>
                </div>
                <div className="space-y-0.5">
                  <span className="text-slate-500">Model ID</span>
                  <p className="font-mono text-[11px] text-slate-800 break-all">
                    {data?.ai.modelId || "-"}
                  </p>
                </div>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href="/assistant">Buka AI Assistant</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
