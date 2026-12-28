"use client";

import * as React from "react";
import { FolderKanban, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState, PageHeader } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api/client";
import { PRIORITY_META, PROJECT_STATUS_META } from "@/lib/constants";
import { formatIndonesianDate, formatLocalDateKey, localInputToUtcIso } from "@/lib/datetime";
import type { ActivityPriority, Project, ProjectStatus } from "@/lib/types";

export default function ProjectsPage() {
  const { profile, preferences } = useAuth();
  const tz = preferences?.timezone || profile?.timezone || "Asia/Makassar";

  const [projects, setProjects] = React.useState<Project[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Project | null>(null);

  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [clientName, setClientName] = React.useState("");
  const [deadline, setDeadline] = React.useState("");
  const [priority, setPriority] = React.useState<ActivityPriority>("medium");
  const [status, setStatus] = React.useState<ProjectStatus>("planned");
  const [progress, setProgress] = React.useState(0);
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiFetch<{ items: Project[] }>("/api/v1/projects");
      setProjects(res.items);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memuat proyek.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setTitle("");
    setDescription("");
    setClientName("");
    setDeadline("");
    setPriority("medium");
    setStatus("planned");
    setProgress(0);
    setOpen(true);
  };

  const openEdit = (p: Project) => {
    setEditing(p);
    setTitle(p.title);
    setDescription(p.description || "");
    setClientName(p.clientName || "");
    setDeadline(p.deadline ? formatLocalDateKey(new Date(p.deadline), tz) : "");
    setPriority(p.priority);
    setStatus(p.status);
    setProgress(p.progress || 0);
    setOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        clientName: clientName.trim() || null,
        deadline: deadline ? localInputToUtcIso(`${deadline}T17:00`, tz) : null,
        priority,
        status,
        progress: Number(progress),
      };
      if (editing) {
        await apiFetch(`/api/v1/projects/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast.success("Proyek diperbarui.");
      } else {
        await apiFetch("/api/v1/projects", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast.success("Proyek baru berhasil dibuat.");
      }
      setOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan proyek.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: Project) => {
    if (!window.confirm(`Hapus proyek "${p.title}"? Aktivitas tertaut tidak akan terhapus.`)) {
      return;
    }
    try {
      await apiFetch(`/api/v1/projects/${p.id}`, { method: "DELETE" });
      toast.success("Proyek dihapus.");
      setProjects((prev) => prev.filter((i) => i.id !== p.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus proyek.");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Manajemen Proyek"
        description="Kelola pekerjaan freelance, proyek mengajar, event, dan progres klien."
        actions={
          <Button onClick={openNew}>
            <Plus className="h-4 w-4" />
            Proyek Baru
          </Button>
        }
      />

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="h-7 w-7 rounded-full border-2 border-indigo-200 border-t-indigo-600 animate-spin" />
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="Belum ada proyek"
          description="Buat proyek untuk mengelompokkan aktivitas, klien, dan deadline dalam satu tempat."
          action={
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" />
              Buat Proyek Pertama
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => {
            const st = PROJECT_STATUS_META[p.status];
            return (
              <Card key={p.id} className="flex flex-col">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="truncate">{p.title}</CardTitle>
                      <CardDescription>
                        {p.clientName || "Proyek Pribadi"}
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <Button variant="ghost" size="icon-sm" onClick={() => openEdit(p)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="hover:text-red-600 hover:bg-red-50"
                        onClick={() => handleDelete(p)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    {p.description && (
                      <p className="text-xs text-slate-600 line-clamp-2">
                        {p.description}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${st.bg} ${st.color}`}
                      >
                        {st.label}
                      </span>
                      <Badge
                        variant={
                          p.priority === "urgent"
                            ? "danger"
                            : p.priority === "high"
                              ? "warning"
                              : "outline"
                        }
                      >
                        {PRIORITY_META[p.priority].label}
                      </Badge>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">Progres</span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {p.progress}%
                      </span>
                    </div>
                    <Progress value={p.progress} />
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        {p.completedActivityCount ?? 0}/{p.activityCount ?? 0} aktivitas selesai
                      </span>
                      {p.deadline && (
                        <span>
                          Deadline {formatIndonesianDate(p.deadline, tz, { shortMonth: true })}
                        </span>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Proyek" : "Proyek Baru"}</DialogTitle>
            <DialogDescription>
              Atur detail klien, tenggat waktu, dan persentase progres proyek.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="p-title">Nama Proyek *</Label>
              <Input
                id="p-title"
                required
                placeholder="Mis: Website Company Profile"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="p-client">Nama Klien / Instansi</Label>
                <Input
                  id="p-client"
                  placeholder="Opsional"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-deadline">Deadline</Label>
                <Input
                  id="p-deadline"
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="p-status">Status</Label>
                <NativeSelect
                  id="p-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                >
                  {Object.entries(PROJECT_STATUS_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-prio">Prioritas</Label>
                <NativeSelect
                  id="p-prio"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as ActivityPriority)}
                >
                  {Object.entries(PRIORITY_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <Label htmlFor="p-prog">Progres ({progress}%)</Label>
              </div>
              <input
                id="p-prog"
                type="range"
                min={0}
                max={100}
                step={5}
                value={progress}
                onChange={(e) => setProgress(Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-desc">Deskripsi</Label>
              <Textarea
                id="p-desc"
                rows={3}
                placeholder="Ruang lingkup dan catatan penting proyek..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" loading={saving}>
                Simpan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
