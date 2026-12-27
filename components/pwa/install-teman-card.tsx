"use client";

import * as React from "react";
import { Download, MonitorSmartphone, Share, Smartphone, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type InstallMode = "hidden" | "chromium" | "ios_safari" | "other_browser";

function detectIosSafari(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const isIos =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isOtherIosBrowser = /CriOS|FxiOS|OPiOS|EdgiOS/i.test(ua);
  return isIos && /Safari/i.test(ua) && !isOtherIosBrowser;
}

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function InstallTemanCard() {
  const [mode, setMode] = React.useState<InstallMode>("hidden");
  const [deferredPrompt, setDeferredPrompt] =
    React.useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = React.useState(false);
  const [dismissed, setDismissed] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    if (isStandaloneMode()) {
      setMode("hidden");
      return;
    }

    if (detectIosSafari()) {
      setMode("ios_safari");
    } else {
      setMode("other_browser");
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setMode("chromium");
    };

    const onInstalled = () => {
      setDeferredPrompt(null);
      setMode("hidden");
      toast.success("TEMAN berhasil dipasang di perangkat Anda!");
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (mode === "hidden" || dismissed) return null;

  const handleInstallClick = async () => {
    if (mode === "chromium" && deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setMode("hidden");
      }
      setDeferredPrompt(null);
    } else if (mode === "ios_safari") {
      setShowIosGuide((prev) => !prev);
    }
  };

  if (mode === "other_browser") {
    return (
      <Card className="border-blue-200/70 bg-blue-50/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600/10 text-blue-700">
            <MonitorSmartphone className="h-4.5 w-4.5" />
          </div>
          <p className="text-xs text-slate-700">
            Ingin memasang <strong>TEMAN</strong> sebagai aplikasi? Gunakan Chrome, Edge,
            atau Safari (iOS) melalui HTTPS untuk pengalaman instalasi PWA penuh.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
          aria-label="Tutup"
        >
          <X className="h-4 w-4" />
        </button>
      </Card>
    );
  }

  return (
    <Card className="border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50/60 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            {mode === "ios_safari" ? (
              <Smartphone className="h-5 w-5" />
            ) : (
              <Download className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">
              Pasang Aplikasi TEMAN
            </p>
            <p className="text-xs text-slate-600">
              {mode === "ios_safari"
                ? "Tambahkan TEMAN ke layar utama iPhone/iPad Anda untuk akses cepat & standalone."
                : "Akses cepat dari layar utama dalam mode standalone dan dukungan push notification."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            size="sm"
            onClick={handleInstallClick}
            className="bg-blue-600 hover:bg-blue-700 text-white"
          >
            {mode === "ios_safari" ? (
              <Share className="h-3.5 w-3.5" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Install TEMAN
          </Button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {mode === "ios_safari" && showIosGuide && (
        <div className="rounded-xl border border-blue-200 bg-white p-3.5 text-xs text-slate-700 space-y-1.5">
          <p className="font-semibold text-slate-900">
            Panduan Instalasi di iOS (Safari):
          </p>
          <ol className="list-decimal pl-4 space-y-1">
            <li>Buka TEMAN melalui Safari.</li>
            <li>Tekan tombol Share.</li>
            <li>Pilih Add to Home Screen.</li>
            <li>Tekan Add.</li>
          </ol>
        </div>
      )}
    </Card>
  );
}
