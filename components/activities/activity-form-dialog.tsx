"use client";

import * as React from "react";
import { ExternalLink, LocateFixed, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api/client";
import {
  CATEGORY_META,
  DEFAULT_TIMEZONE,
  PRIORITY_META,
  RECURRENCE_LABELS,
  STATUS_META,
} from "@/lib/constants";
import { AutoTimezoneField, type AutoTimezoneSource } from "@/components/shared/auto-timezone-field";
import { getTimezoneAbbr, localInputToUtcIso, utcIsoToLocalInput } from "@/lib/datetime";
import {
  detectBrowserTimezone,
  detectTimezoneFromLiveLocation,
  formatCoordsLabel,
  inferIndonesianTimezone,
  requestBrowserCoordinates,
} from "@/lib/location";
import { getGoogleMapsUrl } from "@/lib/utils";
import type {
  Activity,
  ActivityCategory,
  ActivityPriority,
  ActivityStatus,
  Project,
  RecurrenceFrequency,
} from "@/lib/types";

interface InitialDraft {
  title?: string;
  category?: ActivityCategory;
  description?: string;
  startAt?: string | null;
  endAt?: string | null;
  location?: string | null;
  meetingUrl?: string | null;
  priority?: ActivityPriority;
  allDay?: boolean;
  preparationNotes?: string;
  initialChecklist?: string[];
  projectId?: string | null;
}

export function ActivityFormDialog({
  open,
  onOpenChange,
  activity,
  draft,
  timezone = DEFAULT_TIMEZONE,
  projects = [],
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activity?: Activity | null;
  draft?: InitialDraft | null;
  timezone?: string;
  projects?: Project[];
  onSaved: (saved: Activity) => void;
}) {
  const isEdit = Boolean(activity);
  const [title, setTitle] = React.useState("");
  const [category, setCategory] = React.useState<ActivityCategory>("teaching");
  const [description, setDescription] = React.useState("");
  const [tz, setTz] = React.useState(timezone);
  const [tzSource, setTzSource] = React.useState<AutoTimezoneSource>("profile");
  const [detectingTz, setDetectingTz] = React.useState(false);
  const [startLocal, setStartLocal] = React.useState("");
  const [endLocal, setEndLocal] = React.useState("");
  const [allDay, setAllDay] = React.useState(false);
  const [location, setLocation] = React.useState("");
  const [meetingUrl, setMeetingUrl] = React.useState("");
  const [priority, setPriority] = React.useState<ActivityPriority>("medium");
  const [status, setStatus] = React.useState<ActivityStatus>("planned");
  const [recurrenceFreq, setRecurrenceFreq] = React.useState<RecurrenceFrequency>("none");
  const [recurrenceInterval, setRecurrenceInterval] = React.useState("1");
  const [projectId, setProjectId] = React.useState("");
  const [preparationNotes, setPreparationNotes] = React.useState("");
  const [checklistItems, setChecklistItems] = React.useState<string[]>([]);
  const [checklistInput, setChecklistInput] = React.useState("");
  const [syncToGoogle, setSyncToGoogle] = React.useState(false);
  const [createGoogleMeet, setCreateGoogleMeet] = React.useState(false);
  const [locating, setLocating] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    if (activity) {
      // Zona waktu selalu otomatis mengikuti live location pengguna saat ini
      const useTz = timezone || activity.timezone || DEFAULT_TIMEZONE;
      setTitle(activity.title);
      setCategory(activity.category);
      setDescription(activity.description || "");
      setTz(useTz);
      setTzSource("profile");
      setStartLocal(utcIsoToLocalInput(activity.startAt, useTz));
      setEndLocal(utcIsoToLocalInput(activity.endAt || activity.startAt, useTz));
      setAllDay(Boolean(activity.allDay));
      setLocation(activity.location || "");
      setMeetingUrl(activity.meetingUrl || "");
      setPriority(activity.priority);
      setStatus(activity.status);
      setRecurrenceFreq(activity.recurrence?.frequency || "none");
      setRecurrenceInterval(String(activity.recurrence?.interval || 1));
      setProjectId(activity.projectId || "");
      setPreparationNotes(activity.preparationNotes || "");
      setChecklistItems([]);
      setSyncToGoogle(false);
      setCreateGoogleMeet(false);
    } else {
      const now = new Date();
      const nextHour = new Date(now.getTime() + 60 * 60 * 1000);
      nextHour.setMinutes(0, 0, 0);
      const endDefault = new Date(nextHour.getTime() + 60 * 60 * 1000);

      setTitle(draft?.title || "");
      setCategory(draft?.category || "teaching");
      setDescription(draft?.description || "");
      setTz(timezone || DEFAULT_TIMEZONE);
      setTzSource("profile");
      setStartLocal(
        draft?.startAt
          ? utcIsoToLocalInput(new Date(draft.startAt).toISOString(), timezone)
          : utcIsoToLocalInput(nextHour.toISOString(), timezone)
      );
      setEndLocal(
        draft?.endAt
          ? utcIsoToLocalInput(new Date(draft.endAt).toISOString(), timezone)
          : utcIsoToLocalInput(endDefault.toISOString(), timezone)
      );
      setAllDay(Boolean(draft?.allDay));
      setLocation(draft?.location || "");
      setMeetingUrl(draft?.meetingUrl || "");
      setPriority(draft?.priority || "medium");
      setStatus("planned");
      setRecurrenceFreq("none");
      setRecurrenceInterval("1");
      setProjectId(draft?.projectId || "");
      setPreparationNotes(draft?.preparationNotes || "");
      setChecklistItems(draft?.initialChecklist || []);
      setSyncToGoogle(false);
      setCreateGoogleMeet(false);
    }
    setChecklistInput("");
  }, [open, activity, draft, timezone]);

  const handleAddChecklist = () => {
    const val = checklistInput.trim();
    if (!val) return;
    setChecklistItems((prev) => [...prev, val]);
    setChecklistInput("");
  };

  const handleRedetectTimezone = async () => {
    setDetectingTz(true);
    try {
      const result = await detectTimezoneFromLiveLocation();
      let nextTz = result.timezone;
      if (result.coords) {
        try {
          const rev = await apiFetch<{ timezone: string | null }>(
            "/api/v1/location/reverse",
            {
              method: "POST",
              body: JSON.stringify({
                lat: result.coords.lat,
                lng: result.coords.lng,
              }),
            }
          );
          if (rev.timezone) nextTz = rev.timezone;
        } catch {
          // Gunakan hasil inferensi koordinat
        }
      }
      setTz(nextTz);
      setTzSource(result.source);
      toast.success(
        `Zona waktu otomatis diperbarui: ${getTimezoneAbbr(nextTz)} (${nextTz}).`
      );
    } finally {
      setDetectingTz(false);
    }
  };

  const handleUseCurrentLocation = async () => {
    setLocating(true);
    try {
      const coords = await requestBrowserCoordinates();
      let label = formatCoordsLabel(coords.lat, coords.lng);
      let nextTz =
        inferIndonesianTimezone(coords.lat, coords.lng) ??
        detectBrowserTimezone();
      try {
        const rev = await apiFetch<{ label: string; timezone: string | null }>(
          "/api/v1/location/reverse",
          {
            method: "POST",
            body: JSON.stringify({ lat: coords.lat, lng: coords.lng }),
          }
        );
        if (rev.label) label = rev.label;
        if (rev.timezone) nextTz = rev.timezone;
      } catch {
        // Fallback ke koordinat
      }
      setLocation(label);
      setTz(nextTz);
      setTzSource("gps");
      toast.success(
        `Lokasi saat ini & zona waktu (${getTimezoneAbbr(nextTz)}) berhasil diisi.`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mendapatkan lokasi perangkat."
      );
    } finally {
      setLocating(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startLocal) {
      toast.error("Judul dan waktu mulai wajib diisi.");
      return;
    }
    setSaving(true);
    try {
      const startAtIso = localInputToUtcIso(startLocal, tz);
      const endAtIso = endLocal
        ? localInputToUtcIso(endLocal, tz)
        : new Date(new Date(startAtIso).getTime() + 60 * 60 * 1000).toISOString();

      if (new Date(endAtIso).getTime() < new Date(startAtIso).getTime()) {
        toast.error("Waktu selesai tidak boleh lebih awal dari waktu mulai.");
        setSaving(false);
        return;
      }

      const commonPayload = {
        title: title.trim(),
        category,
        description: description.trim(),
        startAt: startAtIso,
        endAt: endAtIso,
        allDay,
        timezone: tz,
        location: location.trim() || null,
        meetingUrl: meetingUrl.trim() || null,
        priority,
        status,
        recurrence: {
          frequency: recurrenceFreq,
          interval:
            recurrenceFreq === "custom"
              ? Math.max(1, Number(recurrenceInterval) || 1)
              : 1,
        },
        projectId: projectId || null,
        preparationNotes: preparationNotes.trim(),
        syncToGoogle,
        createGoogleMeet,
      };

      if (isEdit && activity) {
        const res = await apiFetch<{
          activity: Activity;
          googleWarning?: string | null;
        }>(`/api/v1/activities/${activity.id}`, {
          method: "PATCH",
          body: JSON.stringify(commonPayload),
        });
        if (res.googleWarning) {
          toast.warning(`Aktivitas diperbarui, tetapi sinkron Google gagal: ${res.googleWarning}`);
        } else {
          toast.success("Aktivitas berhasil diperbarui & pengingat dihitung ulang.");
        }
        onSaved(res.activity);
      } else {
        const res = await apiFetch<{
          activity: Activity;
          remindersCreated: number;
          googleWarning?: string | null;
        }>("/api/v1/activities", {
          method: "POST",
          body: JSON.stringify({
            ...commonPayload,
            initialChecklist: checklistItems.map((c) => ({ title: c })),
          }),
        });
        if (res.googleWarning) {
          toast.warning(
            `Aktivitas dibuat (${res.remindersCreated} pengingat), tetapi Google Calendar: ${res.googleWarning}`
          );
        } else {
          toast.success(
            `Aktivitas dibuat dengan ${res.remindersCreated} pengingat terjadwal.`
          );
        }
        onSaved(res.activity);
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyimpan aktivitas."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Aktivitas" : "Tambah Aktivitas Baru"}</DialogTitle>
          <DialogDescription>
            Pengingat otomatis akan dihitung ulang sesuai preferensi interval Anda.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="act-title">Nama Aktivitas *</Label>
            <Input
              id="act-title"
              required
              placeholder="Contoh: Mengajar Backend XI RPL"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="act-cat">Kategori</Label>
              <NativeSelect
                id="act-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as ActivityCategory)}
              >
                {Object.entries(CATEGORY_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="act-prio">Prioritas</Label>
              <NativeSelect
                id="act-prio"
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
            <div className="space-y-1.5">
              <Label htmlFor="act-status">Status</Label>
              <NativeSelect
                id="act-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ActivityStatus)}
              >
                {Object.entries(STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="act-start">Mulai *</Label>
              <Input
                id="act-start"
                type="datetime-local"
                required
                value={startLocal}
                onChange={(e) => setStartLocal(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="act-end">Selesai</Label>
              <Input
                id="act-end"
                type="datetime-local"
                value={endLocal}
                onChange={(e) => setEndLocal(e.target.value)}
              />
            </div>
          </div>
          <AutoTimezoneField
            timezone={tz}
            source={tzSource}
            detecting={detectingTz}
            onRedetect={handleRedetectTimezone}
            inline
            className="-mt-1"
          />

          <div className="flex flex-wrap items-center gap-5 pt-0.5">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <Checkbox
                checked={allDay}
                onCheckedChange={(v) => setAllDay(Boolean(v))}
              />
              Sepanjang hari
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <Checkbox
                checked={syncToGoogle}
                onCheckedChange={(v) => setSyncToGoogle(Boolean(v))}
              />
              Sinkron ke Google Calendar
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <Checkbox
                checked={createGoogleMeet}
                onCheckedChange={(v) => {
                  const checked = Boolean(v);
                  setCreateGoogleMeet(checked);
                  if (checked) setSyncToGoogle(true);
                }}
              />
              Buat link Google Meet
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="act-loc">Lokasi</Label>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleUseCurrentLocation}
                    disabled={locating}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:text-emerald-800 hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    <LocateFixed className="h-3 w-3" />
                    {locating ? "Mendeteksi…" : "Lokasi Saat Ini"}
                  </button>
                  {location.trim() && (
                    <a
                      href={getGoogleMapsUrl(location)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-700 hover:underline"
                    >
                      Google Maps
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
              <Input
                id="act-loc"
                placeholder="Nama tempat atau tempel link Google Maps"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="act-meet">Link Meeting (Opsional)</Label>
              <Input
                id="act-meet"
                type="url"
                placeholder={
                  createGoogleMeet
                    ? "Otomatis dibuat saat disimpan"
                    : "https://meet.google.com/..."
                }
                disabled={createGoogleMeet && !meetingUrl}
                value={meetingUrl}
                onChange={(e) => setMeetingUrl(e.target.value)}
              />
              {createGoogleMeet && (
                <p className="text-[11px] text-indigo-600">
                  Link Google Meet akan dibuat otomatis melalui Google Calendar saat aktivitas disimpan.
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="act-rec">Pengulangan</Label>
              <div className="flex gap-2">
                <NativeSelect
                  id="act-rec"
                  value={recurrenceFreq}
                  onChange={(e) => setRecurrenceFreq(e.target.value as RecurrenceFrequency)}
                >
                  {Object.entries(RECURRENCE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </NativeSelect>
                {recurrenceFreq === "custom" && (
                  <Input
                    type="number"
                    min={1}
                    max={365}
                    className="w-24"
                    placeholder="Hari"
                    value={recurrenceInterval}
                    onChange={(e) => setRecurrenceInterval(e.target.value)}
                  />
                )}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="act-proj">Tautkan ke Proyek (Opsional)</Label>
              <NativeSelect
                id="act-proj"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
              >
                <option value="">— Tanpa proyek —</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="act-desc">Deskripsi / Materi</Label>
            <Textarea
              id="act-desc"
              rows={2}
              placeholder="Detail agenda, materi mengajar, atau kebutuhan klien..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="act-prep">Catatan Persiapan</Label>
            <Textarea
              id="act-prep"
              rows={2}
              placeholder="Hal yang harus diperhatikan sebelum acara dimulai..."
              value={preparationNotes}
              onChange={(e) => setPreparationNotes(e.target.value)}
            />
          </div>

          {!isEdit && (
            <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <Label>Checklist Persiapan Awal (Opsional)</Label>
              <div className="flex gap-2">
                <Input
                  placeholder="Contoh: Menyiapkan slide materi"
                  value={checklistInput}
                  onChange={(e) => setChecklistInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddChecklist();
                    }
                  }}
                />
                <Button type="button" variant="secondary" onClick={handleAddChecklist}>
                  <Plus className="h-4 w-4" />
                  Tambah
                </Button>
              </div>
              {checklistItems.length > 0 && (
                <ul className="space-y-1.5 pt-1">
                  {checklistItems.map((item, idx) => (
                    <li
                      key={`${item}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5 text-xs border border-slate-200/70"
                    >
                      <span className="text-slate-700">{item}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setChecklistItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label="Hapus item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button type="submit" loading={saving}>
              {isEdit ? "Simpan Perubahan" : "Simpan Aktivitas"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
