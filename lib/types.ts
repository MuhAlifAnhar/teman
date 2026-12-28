export type UserPlan = "free" | "premium";

export type ActivityCategory =
  | "teaching"
  | "extracurricular"
  | "esports"
  | "freelance"
  | "project"
  | "meeting"
  | "personal"
  | "organization"
  | "other";

export type ActivityStatus =
  | "planned"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "overdue";

export type ActivityPriority = "low" | "medium" | "high" | "urgent";

export type RecurrenceFrequency = "none" | "daily" | "weekly" | "monthly" | "custom";

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  interval?: number;
  endAt?: string | null;
  daysOfWeek?: number[]; // 0 = Minggu ... 6 = Sabtu
}

export interface ActivitySession {
  id: string;
  title: string;
  startAt: string; // ISO string UTC
  endAt: string; // ISO string UTC
  location?: string | null;
  notes?: string | null;
}

export interface ActivityAttachment {
  id: string;
  name: string;
  url: string;
  storagePath: string;
  contentType: string;
  size: number;
  uploadedAt: string;
}

export type SyncStatus = "not_synced" | "synced" | "pending" | "conflict" | "error";

export type ReminderChannel = "whatsapp" | "email" | "push";

export type NotificationCategory =
  | "activity_reminder"
  | "deadline_reminder"
  | "preparation_reminder"
  | "daily_briefing"
  | "project_update"
  | "schedule_conflict"
  | "system_notification";

export interface NotificationSettings {
  pushEnabled: boolean;
  whatsappEnabled: boolean;
  dailyBriefingEnabled: boolean;
  activityReminderEnabled: boolean;
  deadlineReminderEnabled: boolean;
  preparationReminderEnabled: boolean;
  projectUpdateEnabled: boolean;
  scheduleConflictEnabled: boolean;
  systemNotificationEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string; // "HH:mm"
  quietHoursEnd: string; // "HH:mm"
  updatedAt: string;
}

export interface UserDevice {
  deviceId: string;
  fcmToken: string;
  platform: string;
  browser: string;
  deviceName: string;
  isActive: boolean;
  notificationPermission: "granted" | "denied" | "default";
  createdAt: string;
  lastSeenAt: string;
  updatedAt: string;
}

export interface UserDevicePublic {
  deviceId: string;
  tokenPreview: string;
  platform: string;
  browser: string;
  deviceName: string;
  isActive: boolean;
  notificationPermission: "granted" | "denied" | "default";
  createdAt: string;
  lastSeenAt: string;
  updatedAt: string;
}

export interface PushNotificationLog {
  id: string;
  userId: string;
  activityId: string | null;
  reminderId?: string | null;
  deviceId: string;
  category?: NotificationCategory;
  title: string;
  body: string;
  status: "sent" | "failed" | "skipped" | "invalid_token";
  sentAt: string;
  errorMessage: string | null;
}

export type ReminderStatus =
  | "pending"
  | "processing"
  | "sent"
  | "failed"
  | "cancelled";

export interface ReminderOffsetConfig {
  id: string;
  label: string;
  offsetMinutes: number;
  enabled: boolean;
  isDefault?: boolean;
  channels?: ReminderChannel[];
}

export interface QuietHoursConfig {
  enabled: boolean;
  start: string; // "HH:mm" in user timezone
  end: string; // "HH:mm" in user timezone
  behavior: "defer" | "skip";
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phoneNumber: string | null;
  photoURL: string | null;
  timezone: string;
  locationLabel?: string | null;
  locationLat?: number | null;
  locationLng?: number | null;
  locationSource?: "gps" | "manual" | null;
  locationUpdatedAt?: string | null;
  plan: UserPlan;
  emailVerified?: boolean;
  isAdmin?: boolean;
  whatsappVerified?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserPreferences {
  timezone: string;
  language: "id" | "en";
  defaultReminderOffsets: ReminderOffsetConfig[];
  quietHours: QuietHoursConfig;
  whatsappEnabled: boolean;
  emailEnabled: boolean;
  pushEnabled: boolean;
  whatsappGroupId?: string | null;
  autoCreateGoogleMeet?: boolean;
  googleCalendarSyncEnabled?: boolean;
  googleCalendarId?: string | null;
  conflictStrategy?: "newest_wins" | "teman_wins" | "google_wins" | "manual";
  updatedAt: string;
}

export interface Activity {
  id: string;
  userId: string;
  title: string;
  category: ActivityCategory;
  description: string;
  startAt: string; // ISO UTC
  endAt: string; // ISO UTC
  allDay: boolean;
  timezone: string;
  location: string | null;
  meetingUrl: string | null;
  priority: ActivityPriority;
  status: ActivityStatus;
  recurrence: RecurrenceRule;
  preparationNotes: string;
  projectId: string | null;
  sessions: ActivitySession[];
  attachments: ActivityAttachment[];
  // Google Calendar sync metadata
  googleCalendarId?: string | null;
  googleEventId?: string | null;
  googleEtag?: string | null;
  googleUpdatedAt?: string | null;
  syncStatus: SyncStatus;
  lastSyncedAt?: string | null;
  lastModifiedSource: "teman" | "google";
  autoCompleted?: boolean;
  // Checklist summary (computed/cached)
  checklistTotal?: number;
  checklistCompleted?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ChecklistItem {
  id: string;
  userId: string;
  activityId: string;
  title: string;
  description: string;
  isCompleted: boolean;
  autoCompleted?: boolean;
  deadline: string | null; // ISO UTC
  remindAt: string | null; // ISO UTC
  createdAt: string;
  updatedAt: string;
}

export type ProjectStatus = "planned" | "in_progress" | "completed" | "on_hold" | "cancelled";

export interface Project {
  id: string;
  userId: string;
  title: string;
  description: string;
  clientName: string | null;
  deadline: string | null; // ISO UTC
  priority: ActivityPriority;
  progress: number; // 0..100
  status: ProjectStatus;
  activityCount?: number;
  completedActivityCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Reminder {
  id: string;
  userId: string;
  activityId: string;
  checklistId?: string | null;
  label: string;
  offsetMinutes: number | null;
  scheduledAt: string; // ISO UTC
  originalScheduledAt: string; // ISO UTC before quiet hours deferral
  channel: ReminderChannel;
  notificationCategory?: NotificationCategory;
  targetType?: "personal" | "group";
  status: ReminderStatus;
  retryCount: number;
  maxRetries: number;
  nextRetryAt: string | null;
  processingStartedAt: string | null;
  lockedBy: string | null;
  sentAt: string | null;
  errorMessage: string | null;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationLog {
  id: string;
  userId: string;
  activityId: string | null;
  reminderId: string | null;
  channel: ReminderChannel;
  recipientMasked: string;
  message: string;
  status: "sent" | "failed" | "skipped";
  providerResponse: Record<string, unknown> | null;
  sentAt: string;
  errorMessage: string | null;
}

export interface MonthlyUsage {
  id: string; // `${userId}_${YYYY-MM}`
  userId: string;
  month: string; // YYYY-MM
  activitiesCount: number;
  remindersCount: number;
  whatsappSentCount: number;
  aiRequestsCount: number;
  googleSyncCount: number;
  updatedAt: string;
}

export interface PlanQuota {
  maxActivitiesPerMonth: number;
  maxRemindersPerActivity: number;
  maxWhatsappPerMonth: number;
  maxAiRequestsPerMonth: number;
  maxGoogleSyncPerMonth: number;
  allowCustomReminders: boolean;
  allowDailyBriefing: boolean;
}

export interface ParsedActivityDraft {
  title: string;
  category: ActivityCategory;
  description: string;
  startAt: string | null;
  endAt: string | null;
  timezone: string;
  location: string | null;
  meetingUrl: string | null;
  priority: ActivityPriority;
  allDay: boolean;
  preparationNotes: string;
  suggestedChecklist: string[];
  needsConfirmation: boolean;
  clarificationQuestions: string[];
  confidence: number;
}

export interface GeneratedChecklistItem {
  title: string;
  description: string;
  suggestedOffsetHoursBefore?: number | null;
}

export interface DailyBriefingResult {
  dateLabel: string;
  timezone: string;
  summary: string;
  highlights: string[];
  preparationWarnings: string[];
  upcomingDeadlines: string[];
  activityCount: number;
  incompleteChecklistCount: number;
  generatedAt: string;
}

export interface PrioritizedActivityRecommendation {
  activityId: string;
  title: string;
  rank: number;
  recommendedUrgency: ActivityPriority;
  reason: string;
  nextAction: string;
  conflictWarning?: string | null;
}

export interface PrioritizeResult {
  summary: string;
  recommendations: PrioritizedActivityRecommendation[];
  scheduleConflicts: string[];
  generatedAt: string;
}

export interface PreparationPlanStep {
  phase: string;
  suggestedTimeLabel: string;
  task: string;
  details: string;
}

export interface PreparationPlanResult {
  title: string;
  overview: string;
  steps: PreparationPlanStep[];
  risksAndContingencies: string[];
  generatedAt: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
  totalEstimate?: number;
}

export interface IntegrationSummary {
  whatsapp: {
    configuredOnServer: boolean;
    connected: boolean;
    phoneNumber: string | null;
    verified: boolean;
    groupId: string | null;
    enabled: boolean;
    inboundWebhookSupported: false;
  };
  googleCalendar: {
    configuredOnServer: boolean;
    connected: boolean;
    email: string | null;
    calendarId: string | null;
    lastSyncedAt: string | null;
    syncEnabled: boolean;
    autoCreateGoogleMeet: boolean;
    conflictStrategy: "newest_wins" | "teman_wins" | "google_wins" | "manual";
  };
  ai: {
    configuredOnServer: boolean;
    modelId: string | null;
  };
}

export interface AdminOverviewStats {
  totalUsers: number;
  activeUsersLast30Days: number;
  planBreakdown: {
    free: number;
    premium: number;
  };
  totalActivitiesCount: number;
  totalProjectsCount: number;
  notifications: {
    sent: number;
    failed: number;
    skipped: number;
    pendingReminders: number;
    failedReminders: number;
  };
  aiRequestsCurrentMonth: number;
  whatsappSentCurrentMonth: number;
  googleSyncCurrentMonth: number;
  systemEnvStatus: Record<string, boolean>;
  recentDeliveryFailures: Array<{
    id: string;
    channel: ReminderChannel;
    errorMessage: string | null;
    sentAt: string;
    userIdMasked: string;
  }>;
}
