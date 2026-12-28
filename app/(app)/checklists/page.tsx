"use client";

import * as React from "react";
import Link from "next/link";
import { CheckSquare, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState, PageHeader } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { apiFetch } from "@/lib/api/client";
import { CATEGORY_META } from "@/lib/constants";
import { formatIndonesianDate } from "@/lib/datetime";
import type { ActivityCategory, ChecklistItem } from "@/lib/types";
import { cn } from "@/lib/utils";

interface EnrichedChecklist extends ChecklistItem {
  activityTitle: string;
  activityCategory: ActivityCategory;
  activityStartAt: string | null;
}

export default function ChecklistsPage() {
  const { profile, preferences } = useAuth();
  const tz = preferences?.timezone || profile?.timezone || "Asia/Makassar";

  const [items, setItems] = React.useState<EnrichedChecklist[]>([]);
  const [filter, setFilter] = React.useState<"all" | "pending" | "completed">("all");
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiFetch<{ items: EnrichedChecklist[] }>(
        `/api/v1/checklists?status=${filter}`
      );
      setItems(res.items);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal memuat checklist persiapan."
      );
    } finally {
      setLoading(false);
    }
  }, [filter]);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleToggle = async (item: EnrichedChecklist) => {
    const next = !item.isCompleted;
    setItems((prev) =>
      prev.map((i) =>
        i.id === item.id ? { ...i, isCompleted: next, autoCompleted: false } : i
      )
    );
    try {
      await apiFetch(`/api/v1/checklists/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isCompleted: next }),
      });
    } catch {
      setItems((prev) =>
        prev.map((i) =>
          i.id === item.id
            ? { ...i, isCompleted: !next, autoCompleted: item.autoCompleted }
            : i
        )
      );
      toast.error("Gagal memperbarui checklist.");
    }
  };

  const handleDelete = async (item: EnrichedChecklist) => {
    try {
      await apiFetch(`/api/v1/checklists/${item.id}`, { method: "DELETE" });
      setItems((prev) => prev.filter((i) => i.id !== item.id));
    } catch {
      toast.error("Gagal menghapus item.");
    }
  };

  const total = items.length;
  const done = items.filter((i) => i.isCompleted).length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Checklist Persiapan"
        description="Pantau seluruh persiapan lintas aktivitas agar tidak ada yang terlewat."
        actions={
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            {(
              [
                { key: "all", label: "Semua" },
                { key: "pending", label: "Belum Selesai" },
                { key: "completed", label: "Selesai" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setFilter(opt.key)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer",
                  filter === opt.key
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        }
      />

      {total > 0 && (
        <Card>
          <CardContent className="pt-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-600">
              <span>Progres Tampilan Saat Ini</span>
              <span className="tabular-nums text-indigo-700 font-bold">
                {done}/{total} selesai ({pct}%)
              </span>
            </div>
            <Progress value={pct} />
          </CardContent>
        </Card>
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="h-7 w-7 rounded-full border-2 border-indigo-200 border-t-indigo-600 animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="Belum ada item checklist"
          description="Tambahkan checklist langsung pada detail aktivitas atau buat otomatis dengan AI Assistant."
          action={
            <Button asChild variant="outline">
              <Link href="/activities">Buka Daftar Aktivitas</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => {
            const cat = CATEGORY_META[item.activityCategory] ?? CATEGORY_META.other;
            return (
              <Card key={item.id}>
                <div className="p-4 flex items-start gap-3">
                  <Checkbox
                    className="mt-1"
                    checked={item.isCompleted}
                    onCheckedChange={() => handleToggle(item)}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p
                      className={cn(
                        "text-sm font-semibold",
                        item.isCompleted
                          ? "line-through text-slate-400"
                          : "text-slate-900"
                      )}
                    >
                      {item.title}
                    </p>
                    {item.description && (
                      <p className="text-xs text-slate-500">{item.description}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <Link
                        href={`/activities/${item.activityId}`}
                        className="font-medium text-indigo-600 hover:underline"
                      >
                        {item.activityTitle}
                      </Link>
                      <Badge variant="outline" className="text-[10px]">
                        {cat.label}
                      </Badge>
                      {item.autoCompleted && item.isCompleted && (
                        <Badge variant="success" className="text-[10px]">
                          Otomatis selesai (lewat)
                        </Badge>
                      )}
                      {(item.deadline || item.activityStartAt) && (
                        <span>
                          Target:{" "}
                          {formatIndonesianDate(
                            item.deadline || item.activityStartAt!,
                            tz,
                            { shortMonth: true }
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                    aria-label="Hapus checklist"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
