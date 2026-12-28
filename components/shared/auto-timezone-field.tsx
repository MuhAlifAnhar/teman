"use client";

import { Globe2, Loader2, LocateFixed } from "lucide-react";
import { getTimezoneAbbr } from "@/lib/datetime";
import { cn } from "@/lib/utils";

export type AutoTimezoneSource = "gps" | "device" | "profile";

const SOURCE_TEXT: Record<AutoTimezoneSource, string> = {
  gps: "Otomatis dari lokasi GPS perangkat",
  device: "Otomatis mengikuti lokasi / zona waktu perangkat",
  profile: "Otomatis mengikuti lokasi perangkat Anda",
};

export function AutoTimezoneField({
  timezone,
  source = "device",
  detecting = false,
  onRedetect,
  inline = false,
  className,
}: {
  timezone: string;
  source?: AutoTimezoneSource;
  detecting?: boolean;
  onRedetect?: () => void;
  inline?: boolean;
  className?: string;
}) {
  const label = detecting
    ? ""
    : (() => {
        const abbr = getTimezoneAbbr(timezone);
        return abbr === timezone ? timezone : `${abbr} · ${timezone}`;
      })();

  if (inline) {
    return (
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500",
          className
        )}
      >
        <p className="flex flex-wrap items-center gap-1.5 min-w-0">
          <Globe2 className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
          <span>Zona waktu otomatis:</span>
          <strong className="font-semibold text-slate-700">
            {detecting ? "Mendeteksi…" : label}
          </strong>
          <span className="text-slate-400">
            ({detecting ? "meminta lokasi perangkat" : SOURCE_TEXT[source].toLowerCase()})
          </span>
        </p>
        {onRedetect && (
          <button
            type="button"
            onClick={onRedetect}
            disabled={detecting}
            className="inline-flex shrink-0 items-center gap-1 font-medium text-indigo-600 hover:text-indigo-700 hover:underline disabled:opacity-50 cursor-pointer"
          >
            {detecting ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <LocateFixed className="h-3 w-3" />
            )}
            Deteksi ulang
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 min-h-9.5",
        className
      )}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Globe2 className="h-4 w-4 text-indigo-600 shrink-0" />
        <div className="min-w-0 leading-tight">
          <p className="text-sm font-medium text-slate-900 truncate">
            {detecting ? "Mendeteksi lokasi…" : label}
          </p>
          <p className="text-[10.5px] text-slate-500 truncate">
            {detecting ? "Mohon izinkan akses lokasi di browser" : SOURCE_TEXT[source]}
          </p>
        </div>
      </div>
      {onRedetect && (
        <button
          type="button"
          onClick={onRedetect}
          disabled={detecting}
          title="Deteksi ulang zona waktu dari lokasi perangkat"
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-indigo-600 hover:bg-indigo-50 disabled:opacity-50 cursor-pointer"
        >
          {detecting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <LocateFixed className="h-3.5 w-3.5" />
          )}
          <span className="hidden sm:inline">Deteksi Ulang</span>
        </button>
      )}
    </div>
  );
}
