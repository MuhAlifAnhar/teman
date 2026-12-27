import { z } from "zod";
import { safeTimeZone } from "./datetime";

export const activityCategorySchema = z.enum([
  "teaching",
  "extracurricular",
  "esports",
  "freelance",
  "project",
  "meeting",
  "personal",
  "organization",
  "other",
]);

export const activityStatusSchema = z.enum([
  "planned",
  "in_progress",
  "completed",
  "cancelled",
  "overdue",
]);

export const activityPrioritySchema = z.enum(["low", "medium", "high", "urgent"]);

export const recurrenceRuleSchema = z.object({
  frequency: z.enum(["none", "daily", "weekly", "monthly", "custom"]).default("none"),
  interval: z.number().int().min(1).max(365).optional(),
  endAt: z.string().datetime({ offset: true }).nullable().optional(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
});

export const sessionSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().trim().min(1).max(160),
  startAt: z.string().datetime({ offset: true }),
  endAt: z.string().datetime({ offset: true }),
  location: z.string().trim().max(240).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const attachmentSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(200),
  url: z.string().url().max(1500),
  storagePath: z.string().min(1).max(500),
  contentType: z.string().max(120),
  size: z.number().int().min(0).max(20 * 1024 * 1024),
  uploadedAt: z.string().datetime({ offset: true }),
});

export const reminderChannelSchema = z.enum(["whatsapp", "email", "push"]);

export const reminderOffsetSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().trim().min(1).max(120),
  offsetMinutes: z.number().int().min(1).max(60 * 24 * 60), // max 60 hari
  enabled: z.boolean(),
  isDefault: z.boolean().optional(),
  channels: z.array(reminderChannelSchema).optional(),
});

export const quietHoursSchema = z.object({
  enabled: z.boolean(),
  start: z.string().regex(/^\d{2}:\d{2}$/, "Format jam harus HH:mm"),
  end: z.string().regex(/^\d{2}:\d{2}$/, "Format jam harus HH:mm"),
  behavior: z.enum(["defer", "skip"]),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(1, "Nama wajib diisi").max(120).optional(),
  phoneNumber: z.string().trim().max(30).nullable().optional(),
  photoURL: z.string().url().max(1000).nullable().optional(),
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .transform((tz) => safeTimeZone(tz))
    .optional(),
  locationLabel: z.string().trim().max(240).nullable().optional(),
  locationLat: z.number().min(-90).max(90).nullable().optional(),
  locationLng: z.number().min(-180).max(180).nullable().optional(),
  locationSource: z.enum(["gps", "manual"]).nullable().optional(),
  preferences: z
    .object({
      timezone: z
        .string()
        .trim()
        .transform((tz) => safeTimeZone(tz))
        .optional(),
      language: z.enum(["id", "en"]).optional(),
      defaultReminderOffsets: z.array(reminderOffsetSchema).max(25).optional(),
      quietHours: quietHoursSchema.optional(),
      whatsappEnabled: z.boolean().optional(),
      emailEnabled: z.boolean().optional(),
      pushEnabled: z.boolean().optional(),
      whatsappGroupId: z.string().trim().max(120).nullable().optional(),
      autoCreateGoogleMeet: z.boolean().optional(),
      googleCalendarSyncEnabled: z.boolean().optional(),
      googleCalendarId: z.string().trim().max(240).nullable().optional(),
      conflictStrategy: z
        .enum(["newest_wins", "teman_wins", "google_wins", "manual"])
        .optional(),
    })
    .optional(),
});

export const createActivitySchema = z
  .object({
    title: z.string().trim().min(1, "Judul aktivitas wajib diisi").max(200),
    category: activityCategorySchema.default("other"),
    description: z.string().trim().max(4000).default(""),
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }).optional(),
    allDay: z.boolean().default(false),
    timezone: z
      .string()
      .trim()
      .default("Asia/Makassar")
      .transform((tz) => safeTimeZone(tz)),
    location: z.string().trim().max(240).nullable().optional(),
    meetingUrl: z
      .union([z.string().url().max(1000), z.literal(""), z.null()])
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    priority: activityPrioritySchema.default("medium"),
    status: activityStatusSchema.default("planned"),
    recurrence: recurrenceRuleSchema.default({ frequency: "none" }),
    preparationNotes: z.string().trim().max(4000).default(""),
    projectId: z.string().trim().max(128).nullable().optional(),
    sessions: z.array(sessionSchema).max(30).default([]),
    attachments: z.array(attachmentSchema).max(20).default([]),
    initialChecklist: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(200),
          description: z.string().trim().max(1000).optional(),
        })
      )
      .max(30)
      .optional(),
    customReminderOffsetsMinutes: z
      .array(z.number().int().min(1).max(60 * 24 * 60))
      .max(25)
      .optional(),
    createGoogleMeet: z.boolean().optional(),
    syncToGoogle: z.boolean().optional(),
  })
  .refine(
    (data) => {
      if (!data.endAt) return true;
      return new Date(data.endAt).getTime() >= new Date(data.startAt).getTime();
    },
    { message: "Waktu selesai harus sama atau setelah waktu mulai", path: ["endAt"] }
  );

export const updateActivitySchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  category: activityCategorySchema.optional(),
  description: z.string().trim().max(4000).optional(),
  startAt: z.string().datetime({ offset: true }).optional(),
  endAt: z.string().datetime({ offset: true }).optional(),
  allDay: z.boolean().optional(),
  timezone: z
    .string()
    .trim()
    .transform((tz) => safeTimeZone(tz))
    .optional(),
  location: z.string().trim().max(240).nullable().optional(),
  meetingUrl: z
    .union([z.string().url().max(1000), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null)),
  priority: activityPrioritySchema.optional(),
  status: activityStatusSchema.optional(),
  recurrence: recurrenceRuleSchema.optional(),
  preparationNotes: z.string().trim().max(4000).optional(),
  projectId: z.string().trim().max(128).nullable().optional(),
  sessions: z.array(sessionSchema).max(30).optional(),
  attachments: z.array(attachmentSchema).max(20).optional(),
  customReminderOffsetsMinutes: z
    .array(z.number().int().min(1).max(60 * 24 * 60))
    .max(25)
    .optional(),
  recomputeReminders: z.boolean().optional(),
  syncToGoogle: z.boolean().optional(),
  createGoogleMeet: z.boolean().optional(),
});

export const createChecklistSchema = z.object({
  title: z.string().trim().min(1, "Judul checklist wajib diisi").max(200),
  description: z.string().trim().max(1000).default(""),
  deadline: z.string().datetime({ offset: true }).nullable().optional(),
  remindAt: z.string().datetime({ offset: true }).nullable().optional(),
  isCompleted: z.boolean().default(false),
});

export const updateChecklistSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(1000).optional(),
  isCompleted: z.boolean().optional(),
  deadline: z.string().datetime({ offset: true }).nullable().optional(),
  remindAt: z.string().datetime({ offset: true }).nullable().optional(),
});

export const projectStatusSchema = z.enum([
  "planned",
  "in_progress",
  "completed",
  "on_hold",
  "cancelled",
]);

export const createProjectSchema = z.object({
  title: z.string().trim().min(1, "Nama proyek wajib diisi").max(200),
  description: z.string().trim().max(3000).default(""),
  clientName: z.string().trim().max(160).nullable().optional(),
  deadline: z.string().datetime({ offset: true }).nullable().optional(),
  priority: activityPrioritySchema.default("medium"),
  progress: z.number().min(0).max(100).default(0),
  status: projectStatusSchema.default("planned"),
});

export const updateProjectSchema = createProjectSchema.partial();

export const createReminderSchema = z.object({
  activityId: z.string().trim().min(1).max(128),
  checklistId: z.string().trim().max(128).nullable().optional(),
  label: z.string().trim().min(1).max(120).optional(),
  offsetMinutes: z.number().int().min(1).max(60 * 24 * 60).optional(),
  scheduledAt: z.string().datetime({ offset: true }).optional(),
  channel: reminderChannelSchema.default("whatsapp"),
  targetType: z.enum(["personal", "group"]).default("personal"),
});

export const updateReminderSchema = z.object({
  scheduledAt: z.string().datetime({ offset: true }).optional(),
  label: z.string().trim().min(1).max(120).optional(),
  channel: reminderChannelSchema.optional(),
  targetType: z.enum(["personal", "group"]).optional(),
  status: z.enum(["pending", "cancelled"]).optional(),
});

export const whatsappConnectSchema = z.object({
  phoneNumber: z.string().trim().min(8, "Nomor WhatsApp minimal 8 digit").max(25),
  groupId: z.string().trim().max(120).nullable().optional(),
  enabled: z.boolean().default(true),
  verifyWithApi: z.boolean().default(true),
});

export const whatsappCheckSchema = z.object({
  phoneNumber: z.string().trim().min(8).max(25),
});

export const whatsappTestSchema = z.object({
  phoneNumber: z.string().trim().min(8).max(25).optional(),
  groupId: z.string().trim().max(120).optional(),
  mediaUrl: z.string().url().max(1000).optional(),
  message: z.string().trim().max(1000).optional(),
});

export const aiParseActivitySchema = z.object({
  prompt: z.string().trim().min(3, "Masukkan deskripsi aktivitas").max(1500),
  timezone: z.string().trim().optional(),
});

export const aiGenerateChecklistSchema = z.object({
  title: z.string().trim().min(2).max(200),
  category: activityCategorySchema.optional(),
  description: z.string().trim().max(2000).optional(),
  activityId: z.string().trim().max(128).optional(),
});

export const aiDailyBriefingSchema = z.object({
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  scope: z.enum(["today", "tomorrow", "week"]).default("tomorrow"),
});

export const aiPrioritizeSchema = z.object({
  availableHoursToday: z.number().min(0.5).max(24).optional(),
  focusNote: z.string().trim().max(500).optional(),
});

export const aiPrepPlanSchema = z.object({
  activityId: z.string().trim().max(128).optional(),
  title: z.string().trim().min(2).max(200).optional(),
  category: activityCategorySchema.optional(),
  description: z.string().trim().max(2000).optional(),
  startAt: z.string().datetime({ offset: true }).optional(),
});

export const googleSyncSchema = z.object({
  calendarId: z.string().trim().max(240).optional(),
  direction: z.enum(["both", "import", "export"]).default("both"),
  daysAhead: z.number().int().min(1).max(180).default(30),
  daysBack: z.number().int().min(0).max(90).default(7),
  createMeetForNew: z.boolean().optional(),
});

export const adminUpdateUserSchema = z.object({
  plan: z.enum(["free", "premium"]),
});

// --- PWA & Web Push (FCM) Schemas ---
export const notificationCategorySchema = z.enum([
  "activity_reminder",
  "deadline_reminder",
  "preparation_reminder",
  "daily_briefing",
  "project_update",
  "schedule_conflict",
  "system_notification",
]);

export const registerDeviceSchema = z.object({
  deviceId: z.string().trim().min(4).max(128),
  fcmToken: z.string().trim().min(20, "Token FCM tidak valid").max(4096),
  platform: z.string().trim().min(1).max(60).default("Web"),
  browser: z.string().trim().min(1).max(80).default("Browser"),
  deviceName: z.string().trim().min(1).max(120).default("Perangkat Web"),
  notificationPermission: z
    .enum(["granted", "denied", "default"])
    .default("granted"),
});

export const updateDeviceSchema = z.object({
  deviceName: z.string().trim().min(1).max(120).optional(),
  isActive: z.boolean().optional(),
  notificationPermission: z.enum(["granted", "denied", "default"]).optional(),
});

export const updateNotificationSettingsSchema = z.object({
  pushEnabled: z.boolean().optional(),
  whatsappEnabled: z.boolean().optional(),
  dailyBriefingEnabled: z.boolean().optional(),
  activityReminderEnabled: z.boolean().optional(),
  deadlineReminderEnabled: z.boolean().optional(),
  preparationReminderEnabled: z.boolean().optional(),
  projectUpdateEnabled: z.boolean().optional(),
  scheduleConflictEnabled: z.boolean().optional(),
  systemNotificationEnabled: z.boolean().optional(),
  quietHoursEnabled: z.boolean().optional(),
  quietHoursStart: z.string().regex(/^\d{2}:\d{2}$/, "Format jam harus HH:mm").optional(),
  quietHoursEnd: z.string().regex(/^\d{2}:\d{2}$/, "Format jam harus HH:mm").optional(),
});

export const testPushSchema = z.object({
  deviceId: z.string().trim().max(128).optional(),
  title: z.string().trim().max(120).optional(),
  body: z.string().trim().max(300).optional(),
  url: z.string().trim().max(300).optional(),
});

export const reverseLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const aiHelpChatSchema = z.object({
  message: z.string().trim().min(1, "Pertanyaan tidak boleh kosong").max(1000),
  currentPath: z.string().trim().max(200).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(1500),
      })
    )
    .max(12)
    .default([]),
});

export const appHelpOutputSchema = z.object({
  reply: z.string().min(1).max(2500),
  suggestedLinks: z
    .array(
      z.object({
        label: z.string().min(1).max(60),
        href: z.string().min(1).max(120),
      })
    )
    .max(4)
    .catch([]),
});

// --- AI Output Validation Schemas ---
export const parsedActivityOutputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  category: activityCategorySchema.catch("other"),
  description: z.string().trim().max(2000).catch(""),
  startAt: z.string().nullable().catch(null),
  endAt: z.string().nullable().catch(null),
  timezone: z.string().catch("Asia/Makassar"),
  location: z.string().nullable().catch(null),
  meetingUrl: z.string().nullable().catch(null),
  priority: activityPrioritySchema.catch("medium"),
  allDay: z.boolean().catch(false),
  preparationNotes: z.string().max(2000).catch(""),
  suggestedChecklist: z.array(z.string().trim().min(1).max(200)).max(12).catch([]),
  needsConfirmation: z.boolean().catch(true),
  clarificationQuestions: z.array(z.string().max(300)).max(5).catch([]),
  confidence: z.number().min(0).max(1).catch(0.5),
});

export const generatedChecklistOutputSchema = z.object({
  items: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        description: z.string().trim().max(500).catch(""),
        suggestedOffsetHoursBefore: z.number().min(0).max(720).nullable().optional().catch(null),
      })
    )
    .min(1)
    .max(15),
});

export const dailyBriefingOutputSchema = z.object({
  summary: z.string().min(1).max(2000),
  highlights: z.array(z.string().max(400)).max(10).catch([]),
  preparationWarnings: z.array(z.string().max(400)).max(10).catch([]),
  upcomingDeadlines: z.array(z.string().max(400)).max(10).catch([]),
});

export const prioritizeOutputSchema = z.object({
  summary: z.string().min(1).max(1500),
  recommendations: z
    .array(
      z.object({
        activityId: z.string(),
        title: z.string(),
        rank: z.number().int().min(1).max(50),
        recommendedUrgency: activityPrioritySchema.catch("medium"),
        reason: z.string().max(500),
        nextAction: z.string().max(300),
        conflictWarning: z.string().max(300).nullable().optional().catch(null),
      })
    )
    .max(30),
  scheduleConflicts: z.array(z.string().max(400)).max(15).catch([]),
});

export const prepPlanOutputSchema = z.object({
  title: z.string().min(1).max(200),
  overview: z.string().min(1).max(1000),
  steps: z
    .array(
      z.object({
        phase: z.string().max(120),
        suggestedTimeLabel: z.string().max(120),
        task: z.string().max(240),
        details: z.string().max(600),
      })
    )
    .max(12),
  risksAndContingencies: z.array(z.string().max(400)).max(8).catch([]),
});
