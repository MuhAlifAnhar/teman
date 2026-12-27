"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  FolderKanban,
  MapPin,
  Plus,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { ActivityFormDialog } from "@/components/activities/activity-form-dialog";
import { InstallTemanCard } from "@/components/pwa/install-teman-card";
import { useAuth } from "@/components/providers/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { apiFetch } from "@/lib/api/client";
import { CATEGORY_META, PRIORITY_META } from "@/lib/constants";
import {
  formatIndonesianDate,
  formatIndonesianTime,
  getGreetingByTimezone,
  getRelativeTimeLabel,
} from "@/lib/datetime";
import type { Activity, MonthlyUsage, PlanQuota, Project } from "@/lib/types";
import { cn, getGoogleMapsUrl } from "@/lib/utils";

interface DashboardResponse {
  timezone: string;
  todayKey: string;
  stats: {
    todayCount: number;
    todayCompleted: number;
    weekCount: number;
    overdueCount: number;
    completedTotal: number;
    totalActivities: number;
    completionRate: number;
    pendingChecklistsCount: number;
    activeProjectsCount: number;
  };
  todayActivities: Activity[];
  nextActivity: Activity | null;
  needsPreparation: Activity[];
  overdueActivities: Activity[];
  nearestDeadlines: Array<{
    id: string;
    type: "project" | "activity";
    title: string;
    deadline: string;
    priority: Activity["priority"];
    progress: number | null;
  }>;
  weeklySeries: Array<{
    dateKey: string;
    label: string;
    total: number;
    completed: number;
  }>;
  usage: MonthlyUsage;
  quotas: PlanQuota;
}

export default function DashboardPage() {
  const { firebaseUser, profile, preferences } = useAuth();
  const [data, setData] = React.useState<DashboardResponse | null>(null);
  const [projects, setProjects] = React.useState<Project[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [quickAddOpen, setQuickAddOpen] = React.useState(false);

  const tz = data?.timezone || preferences?.timezone || profile?.timezone || "Asia/Makassar";

  const loadDashboard = React.useCallback(async () => {
    try {
      setLoading(true);
      const [dash, projRes] = await Promise.all([
        apiFetch<DashboardResponse>("/api/v1/dashboard"),
        apiFetch<{ items: Project[] }>("/api/v1/projects"),
      ]);
      setData(dash);
      setProjects(projRes.items);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal memuat data dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!firebaseUser) return;
    loadDashboard();
  }, [firebaseUser, loadDashboard]);

  const greeting = getGreetingByTimezone(tz);
  const todayLabel = formatIndonesianDate(new Date(), tz, {
    includeWeekday: true,
  });

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium text-indigo-600">{todayLabel}</p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {greeting}, {profile?.name?.split(" ")[0] || "Teman"}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Berikut ringkasan jadwal, persiapan, dan prioritas Anda saat ini.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadDashboard} disabled={loading}>
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            Muat Ulang
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/assistant">
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
              AI Assistant
            </Link>
          </Button>
          <Button size="sm" onClick={() => setQuickAddOpen(true)}>
            <Plus className="h-4 w-4" />
            Quick Add
          </Button>
        </div>
      </div>

      {/* Install PWA Banner (browser-aware) */}
      <InstallTemanCard />

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Hari Ini</p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
            {data?.stats.todayCount ?? "–"}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {data?.stats.todayCompleted ?? 0} selesai
          </p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Minggu Ini</p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
            {data?.stats.weekCount ?? "–"}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {data?.stats.activeProjectsCount ?? 0} proyek aktif
          </p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Perlu Persiapan</p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold text-amber-600 tabular-nums">
            {data?.stats.pendingChecklistsCount ?? "–"}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">item checklist belum selesai</p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Tertunda / Terlambat</p>
          <p
            className={cn(
              "mt-2 text-2xl sm:text-3xl font-bold tabular-nums",
              (data?.stats.overdueCount ?? 0) > 0 ? "text-red-600" : "text-emerald-600"
            )}
          >
            {data?.stats.overdueCount ?? "–"}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Penyelesaian {data?.stats.completionRate ?? 0}%
          </p>
        </Card>
      </div>

      {/* Next Activity + Completion Stats */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7 border-indigo-200/80 bg-gradient-to-br from-indigo-600 to-indigo-700 text-white shadow-md shadow-indigo-200/50">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white">
                <CalendarClock className="h-3.5 w-3.5" />
                Aktivitas Berikutnya
              </span>
              {data?.nextActivity && (
                <span className="text-xs font-medium text-indigo-100">
                  {getRelativeTimeLabel(data.nextActivity.startAt)}
                </span>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {data?.nextActivity ? (
              <>
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                    {data.nextActivity.title}
                  </h2>
                  <p className="mt-1 text-sm text-indigo-100 line-clamp-2">
                    {data.nextActivity.description || "Tidak ada deskripsi tambahan."}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-indigo-50">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" />
                    {formatIndonesianDate(data.nextActivity.startAt, tz, {
                      shortMonth: true,
                    })}{" "}
                    · {formatIndonesianTime(data.nextActivity.startAt, tz)}
                  </span>
                  {data.nextActivity.location && (
                    <a
                      href={getGoogleMapsUrl(data.nextActivity.location)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 hover:underline"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      {data.nextActivity.location}
                    </a>
                  )}
                </div>
                {(data.nextActivity.checklistTotal ?? 0) > 0 && (
                  <div className="rounded-xl bg-white/10 p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span>Kesiapan Persiapan</span>
                      <span className="font-semibold tabular-nums">
                        {data.nextActivity.checklistCompleted ?? 0}/
                        {data.nextActivity.checklistTotal ?? 0} selesai
                      </span>
                    </div>
                    <Progress
                      value={
                        ((data.nextActivity.checklistCompleted ?? 0) /
                          (data.nextActivity.checklistTotal || 1)) *
                        100
                      }
                      className="bg-white/20"
                      indicatorClassName="bg-white"
                    />
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    asChild
                    className="bg-white text-indigo-700 hover:bg-indigo-50"
                  >
                    <Link href={`/activities/${data.nextActivity.id}`}>
                      Detail &amp; Persiapan
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                  {data.nextActivity.meetingUrl && (
                    <Button
                      variant="outline"
                      size="sm"
                      asChild
                      className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                    >
                      <a
                        href={data.nextActivity.meetingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Join Meeting
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  )}
                </div>
              </>
            ) : (
              <div className="py-4 space-y-3">
                <p className="text-lg font-semibold">Belum ada aktivitas terjadwal berikutnya</p>
                <p className="text-sm text-indigo-100">
                  Tambahkan jadwal baru atau gunakan AI Assistant untuk mengubah kalimat alami menjadi aktivitas.
                </p>
                <Button
                  size="sm"
                  onClick={() => setQuickAddOpen(true)}
                  className="bg-white text-indigo-700 hover:bg-indigo-50"
                >
                  <Plus className="h-4 w-4" />
                  Tambah Aktivitas
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Statistik Penyelesaian</CardTitle>
            <CardDescription>
              Progres keseluruhan &amp; pemakaian kuota bulan ini
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-slate-700">Aktivitas selesai</span>
                <span className="font-bold text-indigo-700 tabular-nums">
                  {data?.stats.completionRate ?? 0}%
                </span>
              </div>
              <Progress value={data?.stats.completionRate ?? 0} />
              <p className="text-[11px] text-slate-500">
                {data?.stats.completedTotal ?? 0} dari {data?.stats.totalActivities ?? 0} total aktivitas
              </p>
            </div>

            {data?.usage && data?.quotas && (
              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] text-slate-500">WhatsApp bulan ini</p>
                  <p className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                    {data.usage.whatsappSentCount} / {data.quotas.maxWhatsappPerMonth}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] text-slate-500">Request AI</p>
                  <p className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                    {data.usage.aiRequestsCount} / {data.quotas.maxAiRequestsPerMonth}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] text-slate-500">Aktivitas dibuat</p>
                  <p className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                    {data.usage.activitiesCount} / {data.quotas.maxActivitiesPerMonth}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] text-slate-500">Sinkron Google</p>
                  <p className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                    {data.usage.googleSyncCount} / {data.quotas.maxGoogleSyncPerMonth}
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Today & Weekly Chart */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Aktivitas Hari Ini</CardTitle>
              <CardDescription>{todayLabel}</CardDescription>
            </div>
            <Link
              href="/activities"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              Lihat semua →
            </Link>
          </CardHeader>
          <CardContent>
            {data && data.todayActivities.length > 0 ? (
              <div className="space-y-2.5">
                {data.todayActivities.map((act) => {
                  const cat = CATEGORY_META[act.category];
                  return (
                    <Link
                      key={act.id}
                      href={`/activities/${act.id}`}
                      className="flex items-start gap-3 rounded-xl border border-slate-200/80 p-3 transition hover:border-indigo-200 hover:bg-indigo-50/20"
                    >
                      <span
                        className={cn(
                          "mt-1.5 h-2.5 w-2.5 rounded-full shrink-0",
                          cat.dot
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            "text-sm font-semibold text-slate-900 truncate",
                            act.status === "completed" && "line-through text-slate-400"
                          )}
                        >
                          {act.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                          <span className="tabular-nums">
                            {act.allDay
                              ? "Sepanjang hari"
                              : formatIndonesianTime(act.startAt, tz)}
                          </span>
                          <span>{cat.label}</span>
                          {act.location && <span>• {act.location}</span>}
                        </div>
                      </div>
                      <Badge
                        variant={
                          act.status === "completed"
                            ? "success"
                            : act.priority === "urgent"
                              ? "danger"
                              : "outline"
                        }
                      >
                        {act.status === "completed"
                          ? "Selesai"
                          : PRIORITY_META[act.priority].label}
                      </Badge>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                icon={CheckCircle2}
                title="Tidak ada aktivitas hari ini"
                description="Jadwal hari ini masih kosong. Tambahkan aktivitas baru bila ada agenda."
                className="py-8"
              />
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Ringkasan 7 Hari ke Depan</CardTitle>
            <CardDescription>Total aktivitas terjadwal dibanding selesai</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {data?.weeklySeries ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.weeklySeries} barGap={4}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: "#64748b" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: "#64748b" }}
                    axisLine={false}
                    tickLine={false}
                    width={28}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid #e2e8f0",
                      fontSize: 12,
                    }}
                  />
                  <Bar
                    dataKey="total"
                    name="Terjadwal"
                    fill="#4f46e5"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="completed"
                    name="Selesai"
                    fill="#10b981"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Needs Preparation, Deadlines, Overdue */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <ClipboardList className="h-4 w-4 text-amber-600" />
              Butuh Persiapan
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data && data.needsPreparation.length > 0 ? (
              <div className="space-y-3">
                {data.needsPreparation.map((act) => {
                  const total = act.checklistTotal ?? 0;
                  const done = act.checklistCompleted ?? 0;
                  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                  return (
                    <Link
                      key={act.id}
                      href={`/activities/${act.id}`}
                      className="block rounded-xl border border-slate-200/80 p-3 hover:border-amber-200 transition"
                    >
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {act.title}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {getRelativeTimeLabel(act.startAt)} ·{" "}
                        {total > 0 ? `${done}/${total} checklist` : "Ada catatan persiapan"}
                      </p>
                      {total > 0 && <Progress value={pct} className="mt-2 h-1.5" indicatorClassName="bg-amber-500" />}
                    </Link>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500 py-4 text-center">
                Semua persiapan aktivitas mendatang sudah beres.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <FolderKanban className="h-4 w-4 text-indigo-600" />
              Deadline Terdekat
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data && data.nearestDeadlines.length > 0 ? (
              <div className="space-y-2.5">
                {data.nearestDeadlines.map((dl) => (
                  <Link
                    key={`${dl.type}-${dl.id}`}
                    href={dl.type === "project" ? "/projects" : `/activities/${dl.id}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 p-3 hover:border-indigo-200 transition"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {dl.title}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {dl.type === "project" ? "Proyek" : "Aktivitas"} ·{" "}
                        {formatIndonesianDate(dl.deadline, tz, { shortMonth: true })}
                      </p>
                    </div>
                    <Badge
                      variant={
                        dl.priority === "urgent"
                          ? "danger"
                          : dl.priority === "high"
                            ? "warning"
                            : "outline"
                      }
                    >
                      {PRIORITY_META[dl.priority].label}
                    </Badge>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 py-4 text-center">
                Belum ada deadline mendesak dalam waktu dekat.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <AlertCircle className="h-4 w-4 text-red-600" />
              Aktivitas Tertunda
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data && data.overdueActivities.length > 0 ? (
              <div className="space-y-2.5">
                {data.overdueActivities.map((act) => (
                  <Link
                    key={act.id}
                    href={`/activities/${act.id}`}
                    className="block rounded-xl border border-red-200/80 bg-red-50/40 p-3 hover:bg-red-50 transition"
                  >
                    <p className="text-sm font-medium text-red-900 truncate">
                      {act.title}
                    </p>
                    <p className="text-[11px] text-red-700 mt-0.5">
                      {formatIndonesianDate(act.startAt, tz, { shortMonth: true })} ·{" "}
                      {getRelativeTimeLabel(act.startAt)}
                    </p>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-xs text-emerald-700 py-4 text-center">
                Tidak ada aktivitas yang tertunda. Kerja bagus!
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <ActivityFormDialog
        open={quickAddOpen}
        onOpenChange={setQuickAddOpen}
        timezone={tz}
        projects={projects}
        onSaved={() => loadDashboard()}
      />
    </div>
  );
}
