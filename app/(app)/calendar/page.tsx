"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";
import { ActivityFormDialog } from "@/components/activities/activity-form-dialog";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/empty-state";
import { apiFetch } from "@/lib/api/client";
import { CATEGORY_META } from "@/lib/constants";
import { formatIndonesianTime, formatLocalDateKey, localInputToUtcIso } from "@/lib/datetime";
import type { Activity, PaginatedResponse, Project } from "@/lib/types";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

export default function CalendarPage() {
  const { profile, preferences } = useAuth();
  const tz = preferences?.timezone || profile?.timezone || "Asia/Makassar";

  const [cursorDate, setCursorDate] = React.useState(() => new Date());
  const [activities, setActivities] = React.useState<Activity[]>([]);
  const [projects, setProjects] = React.useState<Project[]>([]);
  const [selectedDayKey, setSelectedDayKey] = React.useState<string>(() =>
    formatLocalDateKey(new Date(), "Asia/Makassar")
  );
  const hasPickedDayRef = React.useRef(false);
  const [createOpen, setCreateOpen] = React.useState(false);

  React.useEffect(() => {
    if (!hasPickedDayRef.current) {
      setSelectedDayKey(formatLocalDateKey(new Date(), tz));
    }
  }, [tz]);

  const year = cursorDate.getFullYear();
  const month = cursorDate.getMonth();

  const loadMonth = React.useCallback(async () => {
    try {
      const from = new Date(Date.UTC(year, month, -7)).toISOString();
      const to = new Date(Date.UTC(year, month + 1, 14)).toISOString();
      const res = await apiFetch<PaginatedResponse<Activity>>(
        `/api/v1/activities?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&limit=200`
      );
      setActivities(res.items);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal memuat kalender."
      );
    }
  }, [year, month]);

  React.useEffect(() => {
    loadMonth();
  }, [loadMonth]);

  React.useEffect(() => {
    apiFetch<{ items: Project[] }>("/api/v1/projects")
      .then((res) => setProjects(res.items))
      .catch(() => {});
  }, []);

  const byDay = React.useMemo(() => {
    const map = new Map<string, Activity[]>();
    for (const a of activities) {
      if (a.status === "cancelled") continue;
      const key = formatLocalDateKey(new Date(a.startAt), tz);
      const arr = map.get(key) ?? [];
      arr.push(a);
      map.set(key, arr);
    }
    return map;
  }, [activities, tz]);

  const firstDay = new Date(year, month, 1);
  const startOffset = firstDay.getDay();
  const cells: Array<{ date: Date; inMonth: boolean; key: string }> = [];

  for (let i = 0; i < 42; i++) {
    const d = new Date(year, month, 1 - startOffset + i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    cells.push({ date: d, inMonth: d.getMonth() === month, key });
  }

  const todayKey = formatLocalDateKey(new Date(), tz);
  const monthLabel = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(cursorDate);

  const selectedList = byDay.get(selectedDayKey) ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Kalender Aktivitas"
        description={`Tampilan bulanan dalam zona waktu ${tz}.`}
        actions={
          <>
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setCursorDate(new Date(year, month - 1, 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="px-3 text-sm font-semibold text-slate-900 min-w-[140px] text-center capitalize">
                {monthLabel}
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setCursorDate(new Date(year, month + 1, 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                hasPickedDayRef.current = true;
                const now = new Date();
                setCursorDate(now);
                setSelectedDayKey(formatLocalDateKey(now, tz));
              }}
            >
              Hari Ini
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Tambah
            </Button>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-8 overflow-hidden">
          <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/70">
            {WEEKDAYS.map((w) => (
              <div
                key={w}
                className="py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500"
              >
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((cell) => {
              const list = byDay.get(cell.key) ?? [];
              const isToday = cell.key === todayKey;
              const isSelected = cell.key === selectedDayKey;
              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => {
                    hasPickedDayRef.current = true;
                    setSelectedDayKey(cell.key);
                  }}
                  className={cn(
                    "min-h-[82px] sm:min-h-[96px] border-b border-r border-slate-100 p-1.5 text-left align-top transition cursor-pointer hover:bg-indigo-50/40",
                    !cell.inMonth && "bg-slate-50/60 text-slate-400",
                    isSelected && "bg-indigo-50/70 ring-1 ring-inset ring-indigo-300"
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                      isToday && "bg-indigo-600 text-white",
                      !isToday && cell.inMonth && "text-slate-800"
                    )}
                  >
                    {cell.date.getDate()}
                  </span>
                  <div className="mt-1 space-y-0.5">
                    {list.slice(0, 2).map((act) => {
                      const cat = CATEGORY_META[act.category];
                      return (
                        <div
                          key={act.id}
                          className={cn(
                            "truncate rounded px-1 py-0.5 text-[10px] font-medium border",
                            cat.bg,
                            cat.color
                          )}
                        >
                          {act.title}
                        </div>
                      );
                    })}
                    {list.length > 2 && (
                      <p className="text-[10px] font-medium text-slate-500 pl-1">
                        +{list.length - 2} lagi
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        <Card className="lg:col-span-4 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Agenda {selectedDayKey}
              </h2>
              <p className="text-xs text-slate-500">
                {selectedList.length} aktivitas terdaftar
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Baru
            </Button>
          </div>
          <div className="space-y-2.5">
            {selectedList.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">
                Tidak ada aktivitas pada tanggal ini.
              </p>
            ) : (
              selectedList.map((act) => {
                const cat = CATEGORY_META[act.category];
                return (
                  <Link
                    key={act.id}
                    href={`/activities/${act.id}`}
                    className="block rounded-xl border border-slate-200/80 p-3 hover:border-indigo-200 transition space-y-1"
                  >
                    <div className="flex items-center gap-2">
                      <span className={cn("h-2 w-2 rounded-full", cat.dot)} />
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {act.title}
                      </p>
                    </div>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {act.allDay
                        ? "Sepanjang hari"
                        : formatIndonesianTime(act.startAt, tz)}{" "}
                      · {cat.label}
                    </p>
                    {act.location && (
                      <p className="text-[11px] text-slate-500 truncate">
                        {act.location}
                      </p>
                    )}
                  </Link>
                );
              })
            )}
          </div>
        </Card>
      </div>

      <ActivityFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        draft={{
          startAt: localInputToUtcIso(`${selectedDayKey}T09:00`, tz),
          endAt: localInputToUtcIso(`${selectedDayKey}T10:00`, tz),
        }}
        timezone={tz}
        projects={projects}
        onSaved={() => loadMonth()}
      />
    </div>
  );
}
