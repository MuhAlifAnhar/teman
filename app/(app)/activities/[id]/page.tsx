"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ref as storageRef, uploadBytes, getDownloadURL } from "firebase/storage";
import {
  ArrowLeft,
  Bell,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  MapPin,
  MessageCircle,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { ActivityFormDialog } from "@/components/activities/activity-form-dialog";
import { useAuth } from "@/components/providers/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { apiFetch } from "@/lib/api/client";
import {
  CATEGORY_META,
  PRIORITY_META,
  RECURRENCE_LABELS,
  REMINDER_STATUS_META,
  STATUS_META,
} from "@/lib/constants";
import { formatIndonesianDateTime } from "@/lib/datetime";
import { getFirebaseClientStorage } from "@/lib/firebase/client";
import type {
  Activity,
  ChecklistItem,
  GeneratedChecklistItem,
  Project,
  Reminder,
} from "@/lib/types";
import { cn, formatFileSize, getGoogleMapsUrl } from "@/lib/utils";

export default function ActivityDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { firebaseUser, profile, preferences } = useAuth();

  const [activity, setActivity] = React.useState<Activity | null>(null);
  const [checklists, setChecklists] = React.useState<ChecklistItem[]>([]);
  const [reminders, setReminders] = React.useState<Reminder[]>([]);
  const [projects, setProjects] = React.useState<Project[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [editOpen, setEditOpen] = React.useState(false);

  const [newClTitle, setNewClTitle] = React.useState("");
  const [addingCl, setAddingCl] = React.useState(false);
  const [generatingAi, setGeneratingAi] = React.useState(false);
  const [aiSuggestions, setAiSuggestions] = React.useState<GeneratedChecklistItem[]>([]);
  const [uploading, setUploading] = React.useState(false);
  const [testingWa, setTestingWa] = React.useState(false);

  const userTz =
    preferences?.timezone ||
    profile?.timezone ||
    "Asia/Makassar";
  const tz = activity?.timezone || userTz;

  const loadDetail = React.useCallback(async () => {
    try {
      setLoading(true);
      const [detail, projRes] = await Promise.all([
        apiFetch<{
          activity: Activity;
          checklists: ChecklistItem[];
          reminders: Reminder[];
        }>(`/api/v1/activities/${id}`),
        apiFetch<{ items: Project[] }>("/api/v1/projects"),
      ]);
      setActivity(detail.activity);
      setChecklists(detail.checklists);
      setReminders(detail.reminders);
      setProjects(projRes.items);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal memuat detail aktivitas."
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  React.useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const completedCount = checklists.filter((c) => c.isCompleted).length;
  const percent =
    checklists.length > 0
      ? Math.round((completedCount / checklists.length) * 100)
      : 0;

  const handleAddChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClTitle.trim()) return;
    setAddingCl(true);
    try {
      const res = await apiFetch<{ item: ChecklistItem }>(
        `/api/v1/activities/${id}/checklists`,
        {
          method: "POST",
          body: JSON.stringify({ title: newClTitle.trim() }),
        }
      );
      setChecklists((prev) => [...prev, res.item]);
      setNewClTitle("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menambah checklist.");
    } finally {
      setAddingCl(false);
    }
  };

  const handleToggleChecklist = async (item: ChecklistItem) => {
    const next = !item.isCompleted;
    setChecklists((prev) =>
      prev.map((c) =>
        c.id === item.id ? { ...c, isCompleted: next, autoCompleted: false } : c
      )
    );
    try {
      await apiFetch(`/api/v1/checklists/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isCompleted: next }),
      });
    } catch {
      setChecklists((prev) =>
        prev.map((c) =>
          c.id === item.id
            ? { ...c, isCompleted: !next, autoCompleted: item.autoCompleted }
            : c
        )
      );
      toast.error("Gagal memperbarui checklist.");
    }
  };

  const handleDeleteChecklist = async (item: ChecklistItem) => {
    try {
      await apiFetch(`/api/v1/checklists/${item.id}`, { method: "DELETE" });
      setChecklists((prev) => prev.filter((c) => c.id !== item.id));
    } catch {
      toast.error("Gagal menghapus checklist.");
    }
  };

  const handleGenerateAiChecklist = async () => {
    if (!activity) return;
    setGeneratingAi(true);
    try {
      const res = await apiFetch<{ items: GeneratedChecklistItem[] }>(
        "/api/v1/ai/generate-checklist",
        {
          method: "POST",
          body: JSON.stringify({
            activityId: activity.id,
            title: activity.title,
            category: activity.category,
            description: activity.description,
          }),
        }
      );
      setAiSuggestions(res.items);
      toast.success("Saran checklist AI berhasil dibuat. Pilih item yang ingin disimpan.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal membuat checklist dengan AI."
      );
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleSaveAiItem = async (item: GeneratedChecklistItem, idx: number) => {
    try {
      const res = await apiFetch<{ item: ChecklistItem }>(
        `/api/v1/activities/${id}/checklists`,
        {
          method: "POST",
          body: JSON.stringify({
            title: item.title,
            description: item.description || "",
          }),
        }
      );
      setChecklists((prev) => [...prev, res.item]);
      setAiSuggestions((prev) => prev.filter((_, i) => i !== idx));
      toast.success(`"${item.title}" ditambahkan.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menambahkan item.");
    }
  };

  const handleRecomputeReminders = async () => {
    if (!activity) return;
    try {
      await apiFetch(`/api/v1/activities/${activity.id}`, {
        method: "PATCH",
        body: JSON.stringify({ recomputeReminders: true }),
      });
      toast.success("Jadwal pengingat berhasil dihitung ulang.");
      loadDetail();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghitung ulang.");
    }
  };

  const handleTestWhatsAppReminder = async () => {
    if (!activity) return;
    setTestingWa(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        recipientMasked: string;
      }>(`/api/v1/activities/${activity.id}/test-whatsapp-reminder`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      toast.success(
        `Uji pengingat WhatsApp terkirim ke ${res.recipientMasked}! Cek HP atau /notifications.`
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Gagal mengirim uji pengingat WhatsApp."
      );
    } finally {
      setTestingWa(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !firebaseUser || !activity) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Ukuran lampiran maksimal 10 MB.");
      return;
    }
    setUploading(true);
    try {
      const path = `users/${firebaseUser.uid}/attachments/${activity.id}/${Date.now()}-${file.name}`;
      const sRef = storageRef(getFirebaseClientStorage(), path);
      await uploadBytes(sRef, file, { contentType: file.type });
      const url = await getDownloadURL(sRef);
      const newAttachment = {
        id: crypto.randomUUID(),
        name: file.name,
        url,
        storagePath: path,
        contentType: file.type || "application/octet-stream",
        size: file.size,
        uploadedAt: new Date().toISOString(),
      };
      const nextList = [...(activity.attachments || []), newAttachment];
      await apiFetch(`/api/v1/activities/${activity.id}`, {
        method: "PATCH",
        body: JSON.stringify({ attachments: nextList }),
      });
      setActivity({ ...activity, attachments: nextList });
      toast.success("Lampiran berhasil diunggah.");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Gagal mengunggah lampiran. Pastikan Firebase Storage aktif."
      );
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleDeleteActivity = async () => {
    if (!activity) return;
    if (!window.confirm(`Hapus aktivitas "${activity.title}" secara permanen?`)) return;
    try {
      await apiFetch(`/api/v1/activities/${activity.id}`, { method: "DELETE" });
      toast.success("Aktivitas dihapus.");
      router.replace("/activities");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus.");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-7 w-7 rounded-full border-2 border-indigo-200 border-t-indigo-600 animate-spin" />
      </div>
    );
  }

  if (!activity) {
    return (
      <div className="py-16 text-center space-y-3">
        <p className="text-base font-semibold text-slate-800">Aktivitas tidak ditemukan.</p>
        <Button variant="outline" asChild>
          <Link href="/activities">← Kembali ke Aktivitas</Link>
        </Button>
      </div>
    );
  }

  const cat = CATEGORY_META[activity.category];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/activities"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Aktivitas
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {activity.meetingUrl && (
            <Button variant="success" size="sm" asChild>
              <a
                href={activity.meetingUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Join Meeting
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="text-red-600 hover:bg-red-50 hover:text-red-700"
            onClick={handleDeleteActivity}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Hapus
          </Button>
        </div>
      </div>

      {/* Main Info */}
      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-xs font-medium",
                cat.bg,
                cat.color
              )}
            >
              {cat.label}
            </span>
            <Badge
              variant={
                activity.status === "completed"
                  ? "success"
                  : activity.status === "overdue"
                    ? "danger"
                    : "default"
              }
            >
              {STATUS_META[activity.status].label}
              {activity.autoCompleted && activity.status === "completed"
                ? " (Otomatis)"
                : ""}
            </Badge>
            <Badge variant={activity.priority === "urgent" ? "danger" : "outline"}>
              Prioritas: {PRIORITY_META[activity.priority].label}
            </Badge>
            {activity.googleEventId && (
              <Badge variant="success">Tersinkron Google Calendar</Badge>
            )}
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {activity.title}
          </h1>

          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock className="h-4 w-4 text-indigo-600" />
              {formatIndonesianDateTime(activity.startAt, tz)} —{" "}
              {formatIndonesianDateTime(activity.endAt, tz)}
            </span>
            {activity.location && (
              <a
                href={getGoogleMapsUrl(activity.location)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-indigo-600 hover:text-indigo-700 hover:underline font-medium"
                title="Buka lokasi di Google Maps"
              >
                <MapPin className="h-4 w-4 text-indigo-500" />
                {activity.location}
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
            <span className="text-xs text-slate-500 self-center">
              Pengulangan: {RECURRENCE_LABELS[activity.recurrence?.frequency || "none"]}
            </span>
          </div>

          {activity.description && (
            <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700 whitespace-pre-wrap">
              {activity.description}
            </div>
          )}

          {activity.preparationNotes && (
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-4">
              <p className="text-xs font-semibold text-amber-900 mb-1">
                Catatan Persiapan
              </p>
              <p className="text-sm text-amber-800 whitespace-pre-wrap">
                {activity.preparationNotes}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Checklist Section */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex-row items-start justify-between space-y-0 gap-2">
            <div>
              <CardTitle>Checklist Persiapan</CardTitle>
              <CardDescription>
                {completedCount} dari {checklists.length} item selesai ({percent}%)
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              loading={generatingAi}
              onClick={handleGenerateAiChecklist}
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
              Buat dengan AI
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <Progress value={percent} />

            <form onSubmit={handleAddChecklist} className="flex gap-2">
              <Input
                placeholder="Tambah item persiapan baru…"
                value={newClTitle}
                onChange={(e) => setNewClTitle(e.target.value)}
              />
              <Button type="submit" loading={addingCl}>
                <Plus className="h-4 w-4" />
                Tambah
              </Button>
            </form>

            {aiSuggestions.length > 0 && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 space-y-2">
                <p className="text-xs font-semibold text-indigo-900">
                  Saran Checklist dari AI (klik + untuk menyimpan):
                </p>
                {aiSuggestions.map((s, idx) => (
                  <div
                    key={`${s.title}-${idx}`}
                    className="flex items-start justify-between gap-2 rounded-lg bg-white p-2.5 border border-indigo-100"
                  >
                    <div>
                      <p className="text-xs font-semibold text-slate-900">{s.title}</p>
                      {s.description && (
                        <p className="text-[11px] text-slate-500">{s.description}</p>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleSaveAiItem(s, idx)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Simpan
                    </Button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              {checklists.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  Belum ada checklist persiapan untuk aktivitas ini.
                </p>
              ) : (
                checklists.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start gap-3 rounded-xl border border-slate-200/80 p-3 hover:bg-slate-50/70 transition"
                  >
                    <Checkbox
                      className="mt-0.5"
                      checked={item.isCompleted}
                      onCheckedChange={() => handleToggleChecklist(item)}
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "text-sm font-medium",
                          item.isCompleted
                            ? "line-through text-slate-400"
                            : "text-slate-900"
                        )}
                      >
                        {item.title}
                      </p>
                      {item.autoCompleted && item.isCompleted && (
                        <Badge variant="success" className="mt-1 text-[10px]">
                          Otomatis selesai (lewat)
                        </Badge>
                      )}
                      {item.description && (
                        <p className="text-xs text-slate-500 mt-0.5">
                          {item.description}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteChecklist(item)}
                      className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                      aria-label="Hapus item checklist"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Lampiran */}
            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5">
                  <Paperclip className="h-4 w-4 text-slate-400" />
                  Lampiran ({activity.attachments?.length ?? 0})
                </p>
                <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? "Mengunggah…" : "Unggah File"}
                  <input
                    type="file"
                    className="hidden"
                    disabled={uploading}
                    onChange={handleFileUpload}
                  />
                </label>
              </div>
              {activity.attachments && activity.attachments.length > 0 && (
                <ul className="space-y-1.5">
                  {activity.attachments.map((att) => (
                    <li
                      key={att.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200/70 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <a
                        href={att.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-indigo-600 hover:underline truncate"
                      >
                        {att.name}
                      </a>
                      <span className="text-slate-500 ml-2 shrink-0">
                        {formatFileSize(att.size)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Reminders Section */}
        <Card className="lg:col-span-5">
          <CardHeader className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="inline-flex items-center gap-1.5">
                  <Bell className="h-4 w-4 text-indigo-600" />
                  Jadwal Pengingat
                </CardTitle>
                <CardDescription>
                  {reminders.filter((r) => r.status === "pending").length} menunggu kirim
                </CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={handleRecomputeReminders}>
                <RefreshCw className="h-3.5 w-3.5" />
                Hitung Ulang
              </Button>
            </div>
            <Button
              variant="outline"
              size="sm"
              loading={testingWa}
              onClick={handleTestWhatsAppReminder}
              className="w-full border-emerald-200 bg-emerald-50/60 text-emerald-800 hover:bg-emerald-100/70 hover:text-emerald-900"
            >
              <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
              Uji Kirim Pengingat ke WhatsApp
            </Button>
          </CardHeader>
          <CardContent>
            {reminders.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Belum ada pengingat terjadwal untuk aktivitas ini.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {reminders.map((rem) => {
                  const meta = REMINDER_STATUS_META[rem.status];
                  return (
                    <div
                      key={rem.id}
                      className="rounded-xl border border-slate-200/80 p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900">
                          {rem.label}
                        </p>
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[10px] font-medium",
                            meta.bg,
                            meta.color
                          )}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {formatIndonesianDateTime(rem.scheduledAt, tz)} ·{" "}
                        {rem.channel.toUpperCase()}
                      </p>
                      {rem.errorMessage && (
                        <p className="text-[11px] text-red-600">{rem.errorMessage}</p>
                      )}
                      {rem.sentAt && (
                        <p className="text-[11px] text-emerald-700 inline-flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          Terkirim {formatIndonesianDateTime(rem.sentAt, tz)}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ActivityFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        activity={activity}
        timezone={userTz}
        projects={projects}
        onSaved={() => loadDetail()}
      />
    </div>
  );
}
