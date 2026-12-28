"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  ListTodo,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { ActivityFormDialog } from "@/components/activities/activity-form-dialog";
import { useAuth } from "@/components/providers/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Progress } from "@/components/ui/progress";
import { apiFetch } from "@/lib/api/client";
import { CATEGORY_META, PRIORITY_META, STATUS_META } from "@/lib/constants";
import { formatIndonesianDateTime } from "@/lib/datetime";
import type { Activity, PaginatedResponse, Project } from "@/lib/types";
import { cn, getGoogleMapsUrl } from "@/lib/utils";

export default function ActivitiesPage() {
  const searchParams = useSearchParams();
  const { profile, preferences } = useAuth();
  const tz = preferences?.timezone || profile?.timezone || "Asia/Makassar";

  const [items, setItems] = React.useState<Activity[]>([]);
  const [projects, setProjects] = React.useState<Project[]>([]);
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [hasMore, setHasMore] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);

  const [q, setQ] = React.useState("");
  const [category, setCategory] = React.useState("all");
  const [status, setStatus] = React.useState("all");
  const [priority, setPriority] = React.useState("all");

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Activity | null>(null);

  React.useEffect(() => {
    if (searchParams.get("new") === "1") {
      setEditing(null);
      setDialogOpen(true);
    }
  }, [searchParams]);

  const fetchList = React.useCallback(
    async (cursor?: string | null) => {
      try {
        if (cursor) setLoadingMore(true);
        else setLoading(true);
        const params = new URLSearchParams({ limit: "25" });
        if (q.trim()) params.set("q", q.trim());
        if (category !== "all") params.set("category", category);
        if (status !== "all") params.set("status", status);
        if (priority !== "all") params.set("priority", priority);
        if (cursor) params.set("cursor", cursor);

        const res = await apiFetch<PaginatedResponse<Activity>>(
          `/api/v1/activities?${params.toString()}`
        );
        setItems((prev) => (cursor ? [...prev, ...res.items] : res.items));
        setNextCursor(res.nextCursor);
        setHasMore(res.hasMore);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Gagal memuat daftar aktivitas."
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [q, category, status, priority]
  );

  React.useEffect(() => {
    const timer = setTimeout(() => fetchList(null), 200);
    return () => clearTimeout(timer);
  }, [fetchList]);

  React.useEffect(() => {
    apiFetch<{ items: Project[] }>("/api/v1/projects")
      .then((res) => setProjects(res.items))
      .catch(() => {});
  }, []);

  const handleMarkComplete = async (act: Activity) => {
    const nextStatus = act.status === "completed" ? "planned" : "completed";
    try {
      await apiFetch(`/api/v1/activities/${act.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      toast.success(
        nextStatus === "completed"
          ? "Aktivitas ditandai selesai."
          : "Status aktivitas dikembalikan ke Terjadwal."
      );
      fetchList(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui status.");
    }
  };

  const handleDuplicate = async (act: Activity) => {
    try {
      await apiFetch(`/api/v1/activities/${act.id}/duplicate`, {
        method: "POST",
      });
      toast.success("Aktivitas berhasil diduplikasi.");
      fetchList(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menduplikasi.");
    }
  };

  const handleDelete = async (act: Activity) => {
    if (!window.confirm(`Hapus aktivitas "${act.title}" beserta checklist & pengingatnya?`)) {
      return;
    }
    try {
      await apiFetch(`/api/v1/activities/${act.id}`, { method: "DELETE" });
      toast.success("Aktivitas berhasil dihapus.");
      setItems((prev) => prev.filter((i) => i.id !== act.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus aktivitas.");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Aktivitas Saya"
        description="Kelola jadwal, status, pengulangan, checklist persiapan, dan pengingat otomatis."
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Tambah Aktivitas
          </Button>
        }
      />

      {/* Search & Filters */}
      <Card>
        <CardContent className="pt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <Input
              className="pl-9"
              placeholder="Cari aktivitas, lokasi…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <NativeSelect value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">Semua Kategori</option>
            {Object.entries(CATEGORY_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">Semua Status</option>
            {Object.entries(STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="all">Semua Prioritas</option>
            {Object.entries(PRIORITY_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </NativeSelect>
        </CardContent>
      </Card>

      {/* Activity List */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="h-7 w-7 rounded-full border-2 border-indigo-200 border-t-indigo-600 animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={ListTodo}
          title="Belum ada aktivitas yang cocok"
          description="Tambahkan aktivitas pertama Anda atau ubah filter pencarian."
          action={
            <Button
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Tambah Aktivitas
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {items.map((act) => {
            const cat = CATEGORY_META[act.category];
            const total = act.checklistTotal ?? 0;
            const done = act.checklistCompleted ?? 0;
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;

            return (
              <Card
                key={act.id}
                className="transition hover:border-indigo-200/90"
              >
                <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
                  <button
                    type="button"
                    onClick={() => handleMarkComplete(act)}
                    className={cn(
                      "hidden sm:flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition cursor-pointer",
                      act.status === "completed"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-600"
                        : "border-slate-200 text-slate-300 hover:border-indigo-300 hover:text-indigo-500"
                    )}
                    title="Tandai selesai / batal selesai"
                  >
                    <CheckCircle2 className="h-5 w-5" />
                  </button>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/activities/${act.id}`}
                        className={cn(
                          "text-base font-semibold text-slate-900 hover:text-indigo-600 transition",
                          act.status === "completed" && "line-through text-slate-400"
                        )}
                      >
                        {act.title}
                      </Link>
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium",
                          cat.bg,
                          cat.color
                        )}
                      >
                        {cat.label}
                      </span>
                      <Badge
                        variant={
                          act.priority === "urgent"
                            ? "danger"
                            : act.priority === "high"
                              ? "warning"
                              : "outline"
                        }
                      >
                        {PRIORITY_META[act.priority].label}
                      </Badge>
                      <Badge
                        variant={
                          act.status === "completed"
                            ? "success"
                            : act.status === "overdue"
                              ? "danger"
                              : "secondary"
                        }
                      >
                        {STATUS_META[act.status].label}
                        {act.autoCompleted && act.status === "completed"
                          ? " (Otomatis)"
                          : ""}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="tabular-nums">
                        {formatIndonesianDateTime(act.startAt, act.timezone || tz)}
                      </span>
                      {act.location && (
                        <a
                          href={getGoogleMapsUrl(act.location)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 hover:text-indigo-600 hover:underline"
                          title="Buka di Google Maps"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          {act.location}
                        </a>
                      )}
                      {act.meetingUrl && (
                        <a
                          href={act.meetingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-600 hover:underline font-medium"
                        >
                          Join Meeting
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    {total > 0 && (
                      <div className="flex items-center gap-3 pt-1 max-w-xs">
                        <Progress value={pct} className="h-1.5" />
                        <span className="text-[11px] font-medium text-slate-600 tabular-nums whitespace-nowrap">
                          {done}/{total} ({pct}%)
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="Edit"
                      onClick={() => {
                        setEditing(act);
                        setDialogOpen(true);
                      }}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="Duplikasi"
                      onClick={() => handleDuplicate(act)}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="Hapus"
                      className="text-slate-500 hover:text-red-600 hover:bg-red-50"
                      onClick={() => handleDelete(act)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}

          {hasMore && (
            <div className="flex justify-center pt-2">
              <Button
                variant="outline"
                loading={loadingMore}
                onClick={() => fetchList(nextCursor)}
              >
                Muat Lebih Banyak
              </Button>
            </div>
          )}
        </div>
      )}

      <ActivityFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        activity={editing}
        timezone={tz}
        projects={projects}
        onSaved={() => fetchList(null)}
      />
    </div>
  );
}
