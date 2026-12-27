import { CalendarCheck2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandLogo({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-600/25">
        <CalendarCheck2 className="h-5 w-5" />
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="text-base font-extrabold tracking-tight text-slate-900">
            TEMAN
          </span>
          <span className="text-[10px] font-medium text-slate-500 tracking-wide">
            Activity Assistant
          </span>
        </div>
      )}
    </div>
  );
}
