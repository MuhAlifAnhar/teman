"use client";

import * as React from "react";
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  ClipboardList,
  Compass,
  ListChecks,
  Plus,
  Sparkles,
  SunMedium,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { ActivityFormDialog } from "@/components/activities/activity-form-dialog";
import { useAuth } from "@/components/providers/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { PageHeader } from "@/components/ui/empty-state";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api/client";
import { CATEGORY_META, PRIORITY_META } from "@/lib/constants";
import type {
  Activity,
  ActivityCategory,
  DailyBriefingResult,
  GeneratedChecklistItem,
  PaginatedResponse,
  ParsedActivityDraft,
  PreparationPlanResult,
  PrioritizeResult,
  Project,
} from "@/lib/types";
import { cn } from "@/lib/utils";

type TabKey = "parse" | "checklist" | "briefing" | "prioritize" | "plan";

export default function AssistantPage() {
  const { profile, preferences, usage, quotas, refreshProfile } = useAuth();
  const tz = preferences?.timezone || profile?.timezone || "Asia/Makassar";

  const [tab, setTab] = React.useState<TabKey>("parse");
  const [activities, setActivities] = React.useState<Activity[]>([]);
  const [projects, setProjects] = React.useState<Project[]>([]);

  // Parse Activity state
  const [parsePrompt, setParsePrompt] = React.useState("");
  const [parseLoading, setParseLoading] = React.useState(false);
  const [parsedDraft, setParsedDraft] = React.useState<ParsedActivityDraft | null>(null);
  const [saveDialogOpen, setSaveDialogOpen] = React.useState(false);

  // Checklist generator state
  const [clTitle, setClTitle] = React.useState("");
  const [clCategory, setClCategory] = React.useState<ActivityCategory>("teaching");
  const [clDesc, setClDesc] = React.useState("");
  const [clActivityId, setClActivityId] = React.useState("");
  const [clLoading, setClLoading] = React.useState(false);
  const [clItems, setClItems] = React.useState<GeneratedChecklistItem[]>([]);
  const [clSaving, setClSaving] = React.useState(false);

  // Daily Briefing state
  const [briefScope, setBriefScope] = React.useState<"today" | "tomorrow" | "week">("tomorrow");
  const [briefLoading, setBriefLoading] = React.useState(false);
  const [briefResult, setBriefResult] = React.useState<DailyBriefingResult | null>(null);

  // Prioritize state
  const [availHours, setAvailHours] = React.useState("6");
  const [focusNote, setFocusNote] = React.useState("");
  const [prioLoading, setPrioLoading] = React.useState(false);
  const [prioResult, setPrioResult] = React.useState<PrioritizeResult | null>(null);

  // Preparation Plan state
  const [planActivityId, setPlanActivityId] = React.useState("");
  const [planTitle, setPlanTitle] = React.useState("");
  const [planDesc, setPlanDesc] = React.useState("");
  const [planLoading, setPlanLoading] = React.useState(false);
  const [planResult, setPlanResult] = React.useState<PreparationPlanResult | null>(null);

  React.useEffect(() => {
    Promise.all([
      apiFetch<PaginatedResponse<Activity>>("/api/v1/activities?limit=60"),
      apiFetch<{ items: Project[] }>("/api/v1/projects"),
    ])
      .then(([a, p]) => {
        setActivities(a.items.filter((x) => x.status !== "cancelled"));
        setProjects(p.items);
      })
      .catch(() => {});
  }, []);

  const handleParse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsePrompt.trim()) return;
    setParseLoading(true);
    try {
      const res = await apiFetch<{ draft: ParsedActivityDraft }>(
        "/api/v1/ai/parse-activity",
        {
          method: "POST",
          body: JSON.stringify({ prompt: parsePrompt.trim(), timezone: tz }),
        }
      );
      setParsedDraft(res.draft);
      refreshProfile();
      toast.success("Draf aktivitas berhasil diekstrak. Periksa sebelum menyimpan.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengekstrak aktivitas.");
    } finally {
      setParseLoading(false);
    }
  };

  const handleGenerateChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetAct = activities.find((a) => a.id === clActivityId);
    const title = targetAct?.title || clTitle.trim();
    if (!title) {
      toast.error("Pilih aktivitas atau isi nama kegiatan.");
      return;
    }
    setClLoading(true);
    try {
      const res = await apiFetch<{ items: GeneratedChecklistItem[] }>(
        "/api/v1/ai/generate-checklist",
        {
          method: "POST",
          body: JSON.stringify({
            title,
            category: targetAct?.category || clCategory,
            description: targetAct?.description || clDesc,
            activityId: targetAct?.id,
          }),
        }
      );
      setClItems(res.items);
      refreshProfile();
      toast.success("Checklist berhasil dibuat. Anda dapat mengedit sebelum menyimpan.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membuat checklist.");
    } finally {
      setClLoading(false);
    }
  };

  const handleSaveChecklistsToActivity = async () => {
    if (!clActivityId) {
      toast.error("Pilih aktivitas tujuan untuk menyimpan checklist.");
      return;
    }
    setClSaving(true);
    try {
      for (const item of clItems) {
        await apiFetch(`/api/v1/activities/${clActivityId}/checklists`, {
          method: "POST",
          body: JSON.stringify({
            title: item.title,
            description: item.description || "",
          }),
        });
      }
      toast.success(`${clItems.length} item checklist berhasil disimpan.`);
      setClItems([]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan checklist.");
    } finally {
      setClSaving(false);
    }
  };

  const handleBriefing = async () => {
    setBriefLoading(true);
    try {
      const res = await apiFetch<{ briefing: DailyBriefingResult }>(
        "/api/v1/ai/daily-briefing",
        {
          method: "POST",
          body: JSON.stringify({ scope: briefScope }),
        }
      );
      setBriefResult(res.briefing);
      refreshProfile();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membuat daily briefing.");
    } finally {
      setBriefLoading(false);
    }
  };

  const handlePrioritize = async () => {
    setPrioLoading(true);
    try {
      const res = await apiFetch<{ result: PrioritizeResult }>(
        "/api/v1/ai/prioritize",
        {
          method: "POST",
          body: JSON.stringify({
            availableHoursToday: Number(availHours) || undefined,
            focusNote: focusNote.trim() || undefined,
          }),
        }
      );
      setPrioResult(res.result);
      refreshProfile();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyusun prioritas.");
    } finally {
      setPrioLoading(false);
    }
  };

  const handlePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planActivityId && !planTitle.trim()) {
      toast.error("Pilih aktivitas atau isi judul kegiatan.");
      return;
    }
    setPlanLoading(true);
    try {
      const res = await apiFetch<{ plan: PreparationPlanResult }>(
        "/api/v1/ai/preparation-plan",
        {
          method: "POST",
          body: JSON.stringify({
            activityId: planActivityId || undefined,
            title: planTitle.trim() || undefined,
            description: planDesc.trim() || undefined,
          }),
        }
      );
      setPlanResult(res.plan);
      refreshProfile();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membuat rencana persiapan.");
    } finally {
      setPlanLoading(false);
    }
  };

  const TABS: Array<{ key: TabKey; label: string; icon: React.ElementType }> = [
    { key: "parse", label: "Ekstrak Aktivitas", icon: CalendarPlus },
    { key: "checklist", label: "Checklist Otomatis", icon: ListChecks },
    { key: "briefing", label: "Daily Briefing", icon: SunMedium },
    { key: "prioritize", label: "Prioritas", icon: Compass },
    { key: "plan", label: "Rencana Persiapan", icon: ClipboardList },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="AI Assistant"
        description="Didukung Google Gemini API dengan fallback model otomatis. Selalu meminta konfirmasi sebelum menyimpan jadwal."
        actions={
          usage && quotas ? (
            <Badge variant="outline" className="py-1 px-3 text-xs tabular-nums">
              Kuota AI bulan ini: {usage.aiRequestsCount} / {quotas.maxAiRequestsPerMonth}
            </Badge>
          ) : null
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={cn(
                "inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium transition cursor-pointer",
                active
                  ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              )}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Parse Activity */}
      {tab === "parse" && (
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle>Ekstraksi Aktivitas dari Bahasa Alami</CardTitle>
              <CardDescription>
                Ketik rencana Anda seperti biasa; AI akan membentuk draf terstruktur untuk Anda periksa.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleParse} className="space-y-4">
                <Textarea
                  rows={5}
                  required
                  placeholder='Contoh: "Besok saya mengajar Backend kelas XI pukul 08.00 dengan materi Express REST API di SMK Telkom Makassar."'
                  value={parsePrompt}
                  onChange={(e) => setParsePrompt(e.target.value)}
                />
                <Button type="submit" loading={parseLoading}>
                  <Sparkles className="h-4 w-4" />
                  Ekstrak Draf Aktivitas
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle>Hasil Ekstraksi</CardTitle>
              <CardDescription>
                Konfirmasi dan lengkapi detail sebelum disimpan ke database.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {parsedDraft ? (
                <div className="space-y-3 text-sm">
                  {parsedDraft.clarificationQuestions.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1">
                      <p className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Mohon Klarifikasi:
                      </p>
                      <ul className="list-disc pl-4 text-xs text-amber-800 space-y-0.5">
                        {parsedDraft.clarificationQuestions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2 text-xs">
                    <p><strong className="text-slate-700">Judul:</strong> {parsedDraft.title}</p>
                    <p>
                      <strong className="text-slate-700">Kategori:</strong>{" "}
                      {CATEGORY_META[parsedDraft.category]?.label ?? parsedDraft.category}
                    </p>
                    <p>
                      <strong className="text-slate-700">Prioritas:</strong>{" "}
                      {PRIORITY_META[parsedDraft.priority]?.label ?? parsedDraft.priority}
                    </p>
                    <p>
                      <strong className="text-slate-700">Mulai:</strong>{" "}
                      {parsedDraft.startAt || "(Belum jelas — lengkapi saat konfirmasi)"}
                    </p>
                    {parsedDraft.location && (
                      <p><strong className="text-slate-700">Lokasi:</strong> {parsedDraft.location}</p>
                    )}
                    {parsedDraft.description && (
                      <p><strong className="text-slate-700">Deskripsi:</strong> {parsedDraft.description}</p>
                    )}
                    {parsedDraft.suggestedChecklist.length > 0 && (
                      <div>
                        <strong className="text-slate-700">Saran Checklist:</strong>
                        <ul className="mt-1 list-disc pl-4 text-slate-600">
                          {parsedDraft.suggestedChecklist.map((c, i) => (
                            <li key={i}>{c}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                  <Button onClick={() => setSaveDialogOpen(true)}>
                    <Plus className="h-4 w-4" />
                    Periksa &amp; Simpan Aktivitas
                  </Button>
                </div>
              ) : (
                <p className="py-10 text-center text-xs text-slate-500">
                  Hasil ekstraksi JSON tervalidasi akan tampil di sini.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab 2: Generate Checklist */}
      {tab === "checklist" && (
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Checklist Persiapan Otomatis</CardTitle>
              <CardDescription>
                Pilih aktivitas yang sudah ada atau tulis kegiatan baru.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleGenerateChecklist} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label>Aktivitas Terdaftar (Opsional)</Label>
                  <NativeSelect
                    value={clActivityId}
                    onChange={(e) => {
                      setClActivityId(e.target.value);
                      const a = activities.find((x) => x.id === e.target.value);
                      if (a) {
                        setClTitle(a.title);
                        setClCategory(a.category);
                        setClDesc(a.description);
                      }
                    }}
                  >
                    <option value="">— Atau tulis kegiatan manual —</option>
                    {activities.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>Nama Kegiatan</Label>
                  <Input
                    placeholder="Contoh: Besok saya ada turnamen esports"
                    value={clTitle}
                    onChange={(e) => setClTitle(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Kategori</Label>
                  <NativeSelect
                    value={clCategory}
                    onChange={(e) => setClCategory(e.target.value as ActivityCategory)}
                  >
                    {Object.entries(CATEGORY_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>Deskripsi Tambahan</Label>
                  <Textarea
                    rows={2}
                    value={clDesc}
                    onChange={(e) => setClDesc(e.target.value)}
                  />
                </div>
                <Button type="submit" loading={clLoading}>
                  <Sparkles className="h-4 w-4" />
                  Buat Checklist dengan AI
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Draf Checklist (Dapat Diedit)</CardTitle>
              <CardDescription>
                Sunting atau hapus item sebelum menyimpan ke aktivitas tujuan.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {clItems.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">
                  Belum ada draf checklist.
                </p>
              ) : (
                <>
                  {clItems.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2 rounded-xl border border-slate-200 p-3"
                    >
                      <div className="flex-1 space-y-1.5">
                        <Input
                          value={item.title}
                          onChange={(e) =>
                            setClItems((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, title: e.target.value } : x
                              )
                            )
                          }
                        />
                        <Input
                          className="text-xs"
                          placeholder="Deskripsi singkat"
                          value={item.description}
                          onChange={(e) =>
                            setClItems((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, description: e.target.value } : x
                              )
                            )
                          }
                        />
                      </div>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="text-slate-400 hover:text-red-600"
                        onClick={() =>
                          setClItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <p className="text-xs text-slate-500">
                      {clActivityId
                        ? "Akan disimpan ke aktivitas yang dipilih."
                        : "Pilih aktivitas di sebelah kiri untuk menyimpan langsung."}
                    </p>
                    <Button
                      onClick={handleSaveChecklistsToActivity}
                      loading={clSaving}
                      disabled={!clActivityId}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Simpan {clItems.length} Item
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab 3: Daily Briefing */}
      {tab === "briefing" && (
        <Card>
          <CardHeader className="flex-row flex-wrap items-end justify-between gap-3 space-y-0">
            <div>
              <CardTitle>Daily Briefing Berbasis Data Asli</CardTitle>
              <CardDescription>
                AI merangkum jadwal dari Firestore Anda tanpa mengarang aktivitas atau deadline.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <NativeSelect
                value={briefScope}
                onChange={(e) =>
                  setBriefScope(e.target.value as "today" | "tomorrow" | "week")
                }
                className="w-40"
              >
                <option value="today">Hari Ini</option>
                <option value="tomorrow">Besok</option>
                <option value="week">7 Hari ke Depan</option>
              </NativeSelect>
              <Button loading={briefLoading} onClick={handleBriefing}>
                <Sparkles className="h-4 w-4" />
                Buat Briefing
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {briefResult ? (
              <div className="space-y-4">
                <div className="rounded-xl bg-indigo-50/70 border border-indigo-200/70 p-4">
                  <p className="text-xs font-semibold text-indigo-700">
                    {briefResult.dateLabel} · {briefResult.activityCount} aktivitas ·{" "}
                    {briefResult.incompleteChecklistCount} checklist belum selesai
                  </p>
                  <p className="mt-2 text-sm text-slate-800 leading-relaxed">
                    {briefResult.summary}
                  </p>
                </div>
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 p-4">
                    <h4 className="text-xs font-semibold text-slate-900 mb-2">Sorotan Jadwal</h4>
                    <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                      {briefResult.highlights.length > 0
                        ? briefResult.highlights.map((h, i) => <li key={i}>{h}</li>)
                        : <li>Tidak ada sorotan khusus.</li>}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
                    <h4 className="text-xs font-semibold text-amber-900 mb-2">Peringatan Persiapan</h4>
                    <ul className="space-y-1.5 text-xs text-amber-800 list-disc pl-4">
                      {briefResult.preparationWarnings.length > 0
                        ? briefResult.preparationWarnings.map((w, i) => <li key={i}>{w}</li>)
                        : <li>Semua persiapan terpantau aman.</li>}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-4">
                    <h4 className="text-xs font-semibold text-slate-900 mb-2">Deadline Terdekat</h4>
                    <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                      {briefResult.upcomingDeadlines.length > 0
                        ? briefResult.upcomingDeadlines.map((d, i) => <li key={i}>{d}</li>)
                        : <li>Tidak ada deadline mendesak.</li>}
                    </ul>
                  </div>
                </div>
              </div>
            ) : (
              <p className="py-10 text-center text-xs text-slate-500">
                Pilih periode lalu klik &ldquo;Buat Briefing&rdquo; untuk mendapatkan rangkuman jadwal Anda.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 4: Prioritize */}
      {tab === "prioritize" && (
        <Card>
          <CardHeader>
            <CardTitle>Rekomendasi Prioritas Aktivitas</CardTitle>
            <CardDescription>
              Hanya berupa rekomendasi — jadwal Anda tidak akan diubah secara otomatis.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3 items-end">
              <div className="space-y-1.5">
                <Label>Waktu Tersedia Hari Ini (jam)</Label>
                <Input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="24"
                  value={availHours}
                  onChange={(e) => setAvailHours(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Catatan Fokus (Opsional)</Label>
                <Input
                  placeholder="Mis: Utamakan persiapan mengajar"
                  value={focusNote}
                  onChange={(e) => setFocusNote(e.target.value)}
                />
              </div>
              <Button loading={prioLoading} onClick={handlePrioritize}>
                <Sparkles className="h-4 w-4" />
                Analisis Prioritas
              </Button>
            </div>

            {prioResult && (
              <div className="space-y-4 pt-2">
                <p className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  {prioResult.summary}
                </p>
                {prioResult.scheduleConflicts.length > 0 && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 space-y-1">
                    <p className="font-semibold">Potensi Konflik Jadwal:</p>
                    <ul className="list-disc pl-4">
                      {prioResult.scheduleConflicts.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="space-y-2.5">
                  {prioResult.recommendations.map((rec) => (
                    <div
                      key={rec.activityId}
                      className="rounded-xl border border-slate-200 p-4 flex items-start gap-3"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white tabular-nums">
                        {rec.rank}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900">
                            {rec.title}
                          </p>
                          <Badge
                            variant={
                              rec.recommendedUrgency === "urgent"
                                ? "danger"
                                : rec.recommendedUrgency === "high"
                                  ? "warning"
                                  : "outline"
                            }
                          >
                            {PRIORITY_META[rec.recommendedUrgency].label}
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-600">{rec.reason}</p>
                        <p className="text-xs font-medium text-indigo-700">
                          Langkah berikut: {rec.nextAction}
                        </p>
                        {rec.conflictWarning && (
                          <p className="text-[11px] text-red-600">
                            ⚠ {rec.conflictWarning}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 5: Preparation Plan */}
      {tab === "plan" && (
        <Card>
          <CardHeader>
            <CardTitle>Rencana Persiapan Bertahap</CardTitle>
            <CardDescription>
              Susun linimasa persiapan terstruktur lengkap dengan mitigasi risiko.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handlePlan} className="grid gap-3 md:grid-cols-4 items-end">
              <div className="space-y-1.5">
                <Label>Aktivitas Terdaftar</Label>
                <NativeSelect
                  value={planActivityId}
                  onChange={(e) => setPlanActivityId(e.target.value)}
                >
                  <option value="">— Manual —</option>
                  {activities.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Judul (jika manual)</Label>
                <Input
                  placeholder="Mis: Seminar Teknologi"
                  value={planTitle}
                  onChange={(e) => setPlanTitle(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Konteks Tambahan</Label>
                <Input
                  placeholder="Opsional"
                  value={planDesc}
                  onChange={(e) => setPlanDesc(e.target.value)}
                />
              </div>
              <Button type="submit" loading={planLoading}>
                <Sparkles className="h-4 w-4" />
                Susun Rencana
              </Button>
            </form>

            {planResult && (
              <div className="space-y-4 pt-2">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <h4 className="text-base font-bold text-slate-900">
                    {planResult.title}
                  </h4>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600">
                    {planResult.overview}
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {planResult.steps.map((s, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 p-4 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="default">{s.phase}</Badge>
                        <span className="text-[11px] font-medium text-slate-500">
                          {s.suggestedTimeLabel}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 pt-1">
                        {s.task}
                      </p>
                      <p className="text-xs text-slate-600">{s.details}</p>
                    </div>
                  ))}
                </div>
                {planResult.risksAndContingencies.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-1.5">
                    <p className="text-xs font-semibold text-amber-900">
                      Risiko &amp; Antisipasi
                    </p>
                    <ul className="list-disc pl-4 text-xs text-amber-800 space-y-0.5">
                      {planResult.risksAndContingencies.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <ActivityFormDialog
        open={saveDialogOpen}
        onOpenChange={setSaveDialogOpen}
        draft={
          parsedDraft
            ? {
                title: parsedDraft.title,
                category: parsedDraft.category,
                description: parsedDraft.description,
                startAt: parsedDraft.startAt,
                endAt: parsedDraft.endAt,
                location: parsedDraft.location,
                meetingUrl: parsedDraft.meetingUrl,
                priority: parsedDraft.priority,
                allDay: parsedDraft.allDay,
                preparationNotes: parsedDraft.preparationNotes,
                initialChecklist: parsedDraft.suggestedChecklist,
              }
            : null
        }
        timezone={tz}
        projects={projects}
        onSaved={(saved) => {
          setActivities((prev) => [saved, ...prev]);
          setParsedDraft(null);
          setParsePrompt("");
        }}
      />
    </div>
  );
}
