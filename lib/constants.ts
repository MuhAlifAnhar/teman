import type {
  ActivityCategory,
  ActivityPriority,
  ActivityStatus,
  PlanQuota,
  ProjectStatus,
  RecurrenceFrequency,
  ReminderOffsetConfig,
  ReminderStatus,
  UserPlan,
} from "./types";

export const APP_NAME = "TEMAN";
export const APP_FULL_NAME = "Task & Event Management Assistant";
export const APP_TAGLINE =
  "Jangan Sekadar Mengingat Jadwal, Persiapkan Setiap Aktivitas.";
export const DEFAULT_TIMEZONE = "Asia/Makassar";

export const TIMEZONE_OPTIONS = [
  { value: "Asia/Makassar", label: "Asia/Makassar (WITA / UTC+8)" },
  { value: "Asia/Jakarta", label: "Asia/Jakarta (WIB / UTC+7)" },
  { value: "Asia/Jayapura", label: "Asia/Jayapura (WIT / UTC+9)" },
  { value: "UTC", label: "UTC (UTC+0)" },
  { value: "Asia/Singapore", label: "Asia/Singapore (SGT / UTC+8)" },
  { value: "Asia/Kuala_Lumpur", label: "Asia/Kuala_Lumpur (MYT / UTC+8)" },
] as const;

export const DEFAULT_REMINDER_OFFSETS: ReminderOffsetConfig[] = [
  { id: "d-3", label: "3 hari sebelumnya (Persiapan awal)", offsetMinutes: 4320, enabled: true, isDefault: true, channels: ["whatsapp"] },
  { id: "d-2", label: "2 hari sebelumnya (Pemeriksaan persiapan)", offsetMinutes: 2880, enabled: true, isDefault: true, channels: ["whatsapp"] },
  { id: "d-1", label: "1 hari sebelumnya (Persiapan akhir)", offsetMinutes: 1440, enabled: true, isDefault: true, channels: ["whatsapp"] },
  { id: "h-21", label: "21 jam sebelumnya (Pengingat lanjutan)", offsetMinutes: 1260, enabled: false, isDefault: true, channels: ["whatsapp"] },
  { id: "h-18", label: "18 jam sebelumnya (Pengingat lanjutan)", offsetMinutes: 1080, enabled: false, isDefault: true, channels: ["whatsapp"] },
  { id: "h-12", label: "12 jam sebelumnya (Pemeriksaan kesiapan)", offsetMinutes: 720, enabled: true, isDefault: true, channels: ["whatsapp"] },
  { id: "h-6", label: "6 jam sebelumnya (Pengingat)", offsetMinutes: 360, enabled: true, isDefault: true, channels: ["whatsapp"] },
  { id: "h-3", label: "3 jam sebelumnya (Persiapan kegiatan)", offsetMinutes: 180, enabled: true, isDefault: true, channels: ["whatsapp"] },
  { id: "h-1", label: "1 jam sebelumnya (Pengingat segera)", offsetMinutes: 60, enabled: true, isDefault: true, channels: ["whatsapp"] },
  { id: "m-30", label: "30 menit sebelumnya (Pengingat terakhir)", offsetMinutes: 30, enabled: true, isDefault: true, channels: ["whatsapp"] },
];

export const DEFAULT_QUIET_HOURS = {
  enabled: false,
  start: "22:00",
  end: "06:00",
  behavior: "defer" as const,
};

export const DEFAULT_NOTIFICATION_SETTINGS = {
  pushEnabled: false,
  whatsappEnabled: false,
  dailyBriefingEnabled: true,
  activityReminderEnabled: true,
  deadlineReminderEnabled: true,
  preparationReminderEnabled: true,
  projectUpdateEnabled: true,
  scheduleConflictEnabled: true,
  systemNotificationEnabled: true,
  quietHoursEnabled: false,
  quietHoursStart: "22:00",
  quietHoursEnd: "06:00",
};

export const NOTIFICATION_CATEGORY_META = {
  activity_reminder: {
    label: "Pengingat Aktivitas",
    description: "Pengingat jadwal kegiatan sesuai interval Anda.",
  },
  deadline_reminder: {
    label: "Deadline Mendatang",
    description: "Pengingat batas waktu pekerjaan dan proyek.",
  },
  preparation_reminder: {
    label: "Pengingat Persiapan",
    description: "Peringatan checklist persiapan yang belum selesai.",
  },
  daily_briefing: {
    label: "Daily Briefing",
    description: "Ringkasan jadwal harian otomatis.",
  },
  project_update: {
    label: "Update Proyek",
    description: "Informasi perkembangan proyek dan klien.",
  },
  schedule_conflict: {
    label: "Bentrok Jadwal",
    description: "Peringatan ketika ada jadwal yang saling tumpang tindih.",
  },
  system_notification: {
    label: "Notifikasi Sistem",
    description: "Informasi penting terkait akun dan sistem TEMAN.",
  },
} as const;

export const CATEGORY_META: Record<
  ActivityCategory,
  { label: string; color: string; bg: string; dot: string }
> = {
  teaching: {
    label: "Mengajar",
    color: "text-indigo-700 border-indigo-200",
    bg: "bg-indigo-50",
    dot: "bg-indigo-600",
  },
  extracurricular: {
    label: "Ekstrakurikuler",
    color: "text-emerald-700 border-emerald-200",
    bg: "bg-emerald-50",
    dot: "bg-emerald-600",
  },
  esports: {
    label: "Esports / Turnamen",
    color: "text-violet-700 border-violet-200",
    bg: "bg-violet-50",
    dot: "bg-violet-600",
  },
  freelance: {
    label: "Freelance",
    color: "text-amber-800 border-amber-200",
    bg: "bg-amber-50",
    dot: "bg-amber-500",
  },
  project: {
    label: "Proyek",
    color: "text-sky-700 border-sky-200",
    bg: "bg-sky-50",
    dot: "bg-sky-600",
  },
  meeting: {
    label: "Rapat / Meeting",
    color: "text-cyan-700 border-cyan-200",
    bg: "bg-cyan-50",
    dot: "bg-cyan-600",
  },
  personal: {
    label: "Pribadi",
    color: "text-rose-700 border-rose-200",
    bg: "bg-rose-50",
    dot: "bg-rose-500",
  },
  organization: {
    label: "Organisasi",
    color: "text-teal-700 border-teal-200",
    bg: "bg-teal-50",
    dot: "bg-teal-600",
  },
  other: {
    label: "Lainnya",
    color: "text-slate-700 border-slate-200",
    bg: "bg-slate-100",
    dot: "bg-slate-500",
  },
};

export const STATUS_META: Record<
  ActivityStatus,
  { label: string; color: string; bg: string }
> = {
  planned: { label: "Terjadwal", color: "text-indigo-700 border-indigo-200", bg: "bg-indigo-50" },
  in_progress: { label: "Berlangsung", color: "text-amber-800 border-amber-200", bg: "bg-amber-50" },
  completed: { label: "Selesai", color: "text-emerald-700 border-emerald-200", bg: "bg-emerald-50" },
  cancelled: { label: "Dibatalkan", color: "text-slate-600 border-slate-200", bg: "bg-slate-100" },
  overdue: { label: "Terlambat", color: "text-red-700 border-red-200", bg: "bg-red-50" },
};

export const PRIORITY_META: Record<
  ActivityPriority,
  { label: string; color: string; bg: string; weight: number }
> = {
  low: { label: "Rendah", color: "text-slate-600 border-slate-200", bg: "bg-slate-100", weight: 1 },
  medium: { label: "Sedang", color: "text-sky-700 border-sky-200", bg: "bg-sky-50", weight: 2 },
  high: { label: "Tinggi", color: "text-amber-800 border-amber-200", bg: "bg-amber-50", weight: 3 },
  urgent: { label: "Mendesak", color: "text-red-700 border-red-200", bg: "bg-red-50", weight: 4 },
};

export const PROJECT_STATUS_META: Record<
  ProjectStatus,
  { label: string; color: string; bg: string }
> = {
  planned: { label: "Direncanakan", color: "text-indigo-700 border-indigo-200", bg: "bg-indigo-50" },
  in_progress: { label: "Dikerjakan", color: "text-amber-800 border-amber-200", bg: "bg-amber-50" },
  completed: { label: "Selesai", color: "text-emerald-700 border-emerald-200", bg: "bg-emerald-50" },
  on_hold: { label: "Ditunda", color: "text-slate-700 border-slate-200", bg: "bg-slate-100" },
  cancelled: { label: "Dibatalkan", color: "text-red-700 border-red-200", bg: "bg-red-50" },
};

export const REMINDER_STATUS_META: Record<
  ReminderStatus,
  { label: string; color: string; bg: string }
> = {
  pending: { label: "Menunggu", color: "text-indigo-700 border-indigo-200", bg: "bg-indigo-50" },
  processing: { label: "Diproses", color: "text-amber-800 border-amber-200", bg: "bg-amber-50" },
  sent: { label: "Terkirim", color: "text-emerald-700 border-emerald-200", bg: "bg-emerald-50" },
  failed: { label: "Gagal", color: "text-red-700 border-red-200", bg: "bg-red-50" },
  cancelled: { label: "Dibatalkan", color: "text-slate-600 border-slate-200", bg: "bg-slate-100" },
};

export const RECURRENCE_LABELS: Record<RecurrenceFrequency, string> = {
  none: "Tidak berulang",
  daily: "Setiap hari",
  weekly: "Setiap minggu",
  monthly: "Setiap bulan",
  custom: "Interval khusus",
};

export const PLAN_QUOTAS: Record<UserPlan, PlanQuota> = {
  free: {
    maxActivitiesPerMonth: 100,
    maxRemindersPerActivity: 10,
    maxWhatsappPerMonth: 150,
    maxAiRequestsPerMonth: 40,
    maxGoogleSyncPerMonth: 60,
    allowCustomReminders: true,
    allowDailyBriefing: true,
  },
  premium: {
    maxActivitiesPerMonth: 2000,
    maxRemindersPerActivity: 25,
    maxWhatsappPerMonth: 3000,
    maxAiRequestsPerMonth: 1000,
    maxGoogleSyncPerMonth: 1000,
    allowCustomReminders: true,
    allowDailyBriefing: true,
  },
};

export const COLLECTIONS = {
  USERS: "users",
  ACTIVITIES: "activities",
  CHECKLISTS: "checklists",
  PROJECTS: "projects",
  REMINDERS: "reminders",
  NOTIFICATION_LOGS: "notification_logs",
  PUSH_NOTIFICATION_LOGS: "push_notification_logs",
  USAGE_MONTHLY: "usage_monthly",
  RATE_LIMITS: "rate_limits",
  SYSTEM_CONFIG: "system_config",
} as const;
