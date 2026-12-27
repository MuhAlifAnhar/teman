import type {
  Activity,
  ActivityCategory,
  ChecklistItem,
  DailyBriefingResult,
  GeneratedChecklistItem,
  ParsedActivityDraft,
  PreparationPlanResult,
  PrioritizeResult,
} from "../types";

export interface ParseActivityInput {
  prompt: string;
  timezone: string;
  nowIso: string;
}

export interface GenerateChecklistInput {
  title: string;
  category?: ActivityCategory;
  description?: string;
}

export interface SummarizeScheduleInput {
  timezone: string;
  scope: "today" | "tomorrow" | "week";
  dateLabel: string;
  activities: Array<{
    id: string;
    title: string;
    category: string;
    startAtLocal: string;
    endAtLocal: string;
    location: string | null;
    priority: string;
    status: string;
    checklistTotal: number;
    checklistCompleted: number;
    incompleteChecklistTitles: string[];
  }>;
}

export interface PrioritizeActivitiesInput {
  timezone: string;
  nowLocal: string;
  availableHoursToday?: number;
  focusNote?: string;
  activities: Array<{
    id: string;
    title: string;
    category: string;
    startAtLocal: string;
    endAtLocal: string;
    durationMinutes: number;
    priority: string;
    status: string;
    incompleteChecklistCount: number;
    checklistTotal: number;
    preparationNotes: string;
  }>;
}

export interface PreparationPlanInput {
  title: string;
  category?: ActivityCategory;
  description?: string;
  startAtLocal?: string;
  existingChecklists?: ChecklistItem[];
  timezone: string;
}

export interface AiProvider {
  readonly name: string;
  parseActivity(input: ParseActivityInput): Promise<ParsedActivityDraft>;
  generateChecklist(
    input: GenerateChecklistInput
  ): Promise<GeneratedChecklistItem[]>;
  summarizeSchedule(input: SummarizeScheduleInput): Promise<DailyBriefingResult>;
  generateDailyBriefing(
    input: SummarizeScheduleInput
  ): Promise<DailyBriefingResult>;
  prioritizeActivities(
    input: PrioritizeActivitiesInput
  ): Promise<PrioritizeResult>;
  generatePreparationPlan(
    input: PreparationPlanInput
  ): Promise<PreparationPlanResult>;
}

export type ActivityContextForAi = {
  activity: Activity;
  checklists: ChecklistItem[];
};
