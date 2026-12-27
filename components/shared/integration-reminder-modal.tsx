"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  MessageCircle,
} from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api/client";
import type { IntegrationSummary } from "@/lib/types";

export function IntegrationReminderModal() {
  const pathname = usePathname();
  const { firebaseUser } = useAuth();
  const [open, setOpen] = React.useState(false);
  const [summary, setSummary] = React.useState<IntegrationSummary | null>(null);
  const checkedRef = React.useRef<string | null>(null);

  const isOnIntegrationSetupPage =
    pathname.startsWith("/settings/whatsapp") ||
    pathname.startsWith("/settings/google-calendar");

  React.useEffect(() => {
    if (!firebaseUser) {
      checkedRef.current = null;
      setOpen(false);
      return;
    }
    if (isOnIntegrationSetupPage) {
      setOpen(false);
      return;
    }
    if (checkedRef.current === firebaseUser.uid) return;

    const storageKey = `teman_integration_reminder_dismissed_${firebaseUser.uid}`;
    if (typeof window !== "undefined" && window.sessionStorage.getItem(storageKey) === "1") {
      checkedRef.current = firebaseUser.uid;
      return;
    }

    checkedRef.current = firebaseUser.uid;
    apiFetch<IntegrationSummary>("/api/v1/integrations")
      .then((data) => {
        setSummary(data);
        const waMissing = !data.whatsapp.connected;
        const gcalMissing = !data.googleCalendar.connected;
        if (waMissing || gcalMissing) {
          setOpen(true);
        }
      })
      .catch(() => {
        // Non-blocking: jangan ganggu pengguna bila cek status gagal sementara
      });
  }, [firebaseUser, isOnIntegrationSetupPage]);

  const handleDismiss = () => {
    if (firebaseUser && typeof window !== "undefined") {
      window.sessionStorage.setItem(
        `teman_integration_reminder_dismissed_${firebaseUser.uid}`,
        "1"
      );
    }
    setOpen(false);
  };

  if (!summary) return null;

  const waConnected = summary.whatsapp.connected;
  const gcalConnected = summary.googleCalendar.connected;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) handleDismiss();
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Lengkapi Integrasi Penting</DialogTitle>
          <DialogDescription>
            Ini hanya pengingat agar Anda tidak melewatkan jadwal. Anda tetap bisa
            menggunakan TEMAN sekarang dan mengaturnya kapan saja.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          {/* WhatsApp */}
          <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/70">
                <MessageCircle className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-sm font-semibold text-slate-900">
                    WhatsApp (ApiWa)
                  </p>
                  <Badge variant={waConnected ? "success" : "warning"}>
                    {waConnected ? "Terhubung" : "Belum Diatur"}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500">
                  Agar pengingat aktivitas dan checklist terkirim otomatis ke WA Anda.
                </p>
              </div>
            </div>
            {waConnected ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-1" />
            ) : (
              <Button size="sm" variant="outline" asChild onClick={handleDismiss}>
                <Link href="/settings/whatsapp" className="shrink-0">
                  Atur
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            )}
          </div>

          {/* Google Calendar */}
          <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200/70">
                <CalendarDays className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-sm font-semibold text-slate-900">
                    Google Calendar
                  </p>
                  <Badge variant={gcalConnected ? "success" : "warning"}>
                    {gcalConnected ? "Terhubung" : "Belum Diatur"}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500">
                  Untuk sinkronisasi jadwal 2 arah dan membuat link Google Meet otomatis.
                </p>
              </div>
            </div>
            {gcalConnected ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-1" />
            ) : (
              <Button size="sm" variant="outline" asChild onClick={handleDismiss}>
                <Link href="/settings/google-calendar" className="shrink-0">
                  Hubungkan
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            )}
          </div>
        </div>

        <DialogFooter className="sm:justify-between">
          <Button variant="ghost" size="sm" onClick={handleDismiss}>
            Nanti Saja
          </Button>
          <Button size="sm" asChild onClick={handleDismiss}>
            <Link
              href={!waConnected ? "/settings/whatsapp" : "/settings/google-calendar"}
            >
              Konfigurasi Sekarang
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
