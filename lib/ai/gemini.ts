import { AppError, getGeminiEnv } from "../env";
import { extractJsonObject } from "../utils";
import {
  dailyBriefingOutputSchema,
  generatedChecklistOutputSchema,
  parsedActivityOutputSchema,
  prepPlanOutputSchema,
  prioritizeOutputSchema,
} from "../validation";
import type {
  DailyBriefingResult,
  GeneratedChecklistItem,
  ParsedActivityDraft,
  PreparationPlanResult,
  PrioritizeResult,
} from "../types";
import type {
  AiProvider,
  GenerateChecklistInput,
  ParseActivityInput,
  PreparationPlanInput,
  PrioritizeActivitiesInput,
  SummarizeScheduleInput,
} from "./provider";

const AI_TIMEOUT_MS = 28_000;

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

async function callGeminiSingleModel(
  apiKey: string,
  modelId: string,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 2048,
          responseMimeType: "application/json",
        },
      }),
      signal: controller.signal,
    });

    const text = await res.text();
    let json: GeminiGenerateContentResponse = {};
    try {
      json = JSON.parse(text) as GeminiGenerateContentResponse;
    } catch {
      // tangani di bawah
    }

    if (!res.ok) {
      const detail = json.error?.message || text.slice(0, 220);
      if (
        res.status === 401 ||
        res.status === 403 ||
        (res.status === 400 && /API key/i.test(detail))
      ) {
        throw new AppError(
          "GEMINI_API_KEY tidak valid atau tidak memiliki izin untuk Gemini API.",
          502,
          "AI_AUTH_ERROR"
        );
      }
      if (res.status === 429) {
        throw new AppError(
          `Batas kuota model ${modelId} tercapai.`,
          429,
          "AI_RATE_LIMITED"
        );
      }
      throw new AppError(
        `Model ${modelId} gagal (${res.status}): ${detail}`,
        res.status === 404 ? 404 : 502,
        res.status === 404 ? "AI_MODEL_NOT_FOUND" : "AI_PROVIDER_ERROR"
      );
    }

    const content = json.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? "")
      .join("")
      .trim();

    if (!content) {
      throw new AppError(
        `Respons dari model ${modelId} kosong.`,
        502,
        "AI_EMPTY_RESPONSE"
      );
    }
    return content;
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new AppError(
        `Permintaan ke model ${modelId} melewati batas waktu (timeout).`,
        504,
        "AI_TIMEOUT"
      );
    }
    throw new AppError(
      `Model ${modelId} tidak tersedia.`,
      502,
      "AI_UNAVAILABLE"
    );
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiJson(
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const { apiKey, modelIds } = getGeminiEnv();
  let lastError: AppError | null = null;

  for (const modelId of modelIds) {
    try {
      return await callGeminiSingleModel(apiKey, modelId, systemPrompt, userPrompt);
    } catch (err) {
      const appErr =
        err instanceof AppError
          ? err
          : new AppError("Layanan Gemini AI sedang tidak tersedia.", 502, "AI_UNAVAILABLE");

      // Jangan fallback jika API key sendiri tidak valid
      if (appErr.code === "AI_AUTH_ERROR") {
        throw appErr;
      }

      lastError = appErr;
      console.warn(`[TEMAN AI] Fallback dari ${modelId}: ${appErr.message}`);
    }
  }

  throw (
    lastError ??
    new AppError(
      "Seluruh model Gemini sedang tidak tersedia. Coba lagi beberapa saat lagi.",
      502,
      "AI_UNAVAILABLE"
    )
  );
}

export class GeminiAiProvider implements AiProvider {
  public readonly name = "gemini";

  async parseActivity(input: ParseActivityInput): Promise<ParsedActivityDraft> {
    const systemPrompt = `Anda adalah asisten ekstraksi jadwal untuk aplikasi TEMAN.
Kembalikan HANYA JSON valid tanpa teks tambahan, sesuai skema:
{
  "title": string,
  "category": "teaching" | "extracurricular" | "esports" | "freelance" | "project" | "meeting" | "personal" | "organization" | "other",
  "description": string,
  "startAt": string ISO 8601 dengan offset timezone (mis. "2026-12-28T08:00:00+08:00") atau null jika tanggal/jam tidak jelas,
  "endAt": string ISO 8601 dengan offset timezone atau null,
  "timezone": "${input.timezone}",
  "location": string | null,
  "meetingUrl": string | null,
  "priority": "low" | "medium" | "high" | "urgent",
  "allDay": boolean,
  "preparationNotes": string,
  "suggestedChecklist": string[],
  "needsConfirmation": boolean,
  "clarificationQuestions": string[],
  "confidence": number (0..1)
}
Aturan ketat:
1. Gunakan Bahasa Indonesia.
2. Waktu saat ini (referensi "hari ini", "besok", "lusa"): ${input.nowIso} di timezone ${input.timezone}.
3. Jika tanggal atau jam tidak disebutkan secara jelas, JANGAN mengarang — set startAt: null, needsConfirmation: true, dan tambahkan pertanyaan klarifikasi di clarificationQuestions.
4. Selalu set needsConfirmation: true agar pengguna memeriksa sebelum menyimpan.`;

    const raw = await callGeminiJson(systemPrompt, input.prompt);
    const extracted = extractJsonObject(raw);
    const validated = parsedActivityOutputSchema.parse(extracted);
    return {
      ...validated,
      needsConfirmation: true,
    };
  }

  async generateChecklist(
    input: GenerateChecklistInput
  ): Promise<GeneratedChecklistItem[]> {
    const systemPrompt = `Anda adalah asisten persiapan aktivitas untuk aplikasi TEMAN.
Hasilkan daftar checklist persiapan praktis dan spesifik dalam Bahasa Indonesia.
Kembalikan HANYA JSON valid:
{
  "items": [
    {
      "title": string (singkat & actionable),
      "description": string (penjelasan singkat),
      "suggestedOffsetHoursBefore": number | null
    }
  ]
}
Berikan antara 4 sampai 8 item relevan tanpa item duplikat.`;

    const userPrompt = `Judul aktivitas: ${input.title}
Kategori: ${input.category ?? "other"}
Deskripsi: ${input.description || "-"}`;

    const raw = await callGeminiJson(systemPrompt, userPrompt);
    const extracted = extractJsonObject(raw);
    const validated = generatedChecklistOutputSchema.parse(extracted);
    return validated.items;
  }

  async summarizeSchedule(
    input: SummarizeScheduleInput
  ): Promise<DailyBriefingResult> {
    return this.generateDailyBriefing(input);
  }

  async generateDailyBriefing(
    input: SummarizeScheduleInput
  ): Promise<DailyBriefingResult> {
    const systemPrompt = `Anda adalah asisten Daily Briefing untuk aplikasi TEMAN.
Tulis rangkuman jadwal dalam Bahasa Indonesia yang jelas, ramah, dan terstruktur.
ATURAN ANTI-HALUSINASI KETAT:
- HANYA gunakan data aktivitas yang diberikan di prompt pengguna.
- JANGAN pernah mengarang jadwal, jam, lokasi, deadline, atau status checklist yang tidak tercantum.
- Jika tidak ada aktivitas, nyatakan dengan jelas bahwa belum ada jadwal terdaftar pada periode ini.
Kembalikan HANYA JSON valid:
{
  "summary": string,
  "highlights": string[],
  "preparationWarnings": string[],
  "upcomingDeadlines": string[]
}`;

    const userPrompt = JSON.stringify({
      scope: input.scope,
      dateLabel: input.dateLabel,
      timezone: input.timezone,
      activities: input.activities,
    });

    const raw = await callGeminiJson(systemPrompt, userPrompt);
    const extracted = extractJsonObject(raw);
    const validated = dailyBriefingOutputSchema.parse(extracted);

    const incompleteChecklistCount = input.activities.reduce(
      (sum, a) => sum + Math.max(0, a.checklistTotal - a.checklistCompleted),
      0
    );

    return {
      dateLabel: input.dateLabel,
      timezone: input.timezone,
      summary: validated.summary,
      highlights: validated.highlights,
      preparationWarnings: validated.preparationWarnings,
      upcomingDeadlines: validated.upcomingDeadlines,
      activityCount: input.activities.length,
      incompleteChecklistCount,
      generatedAt: new Date().toISOString(),
    };
  }

  async prioritizeActivities(
    input: PrioritizeActivitiesInput
  ): Promise<PrioritizeResult> {
    const systemPrompt = `Anda adalah asisten prioritas pekerjaan untuk aplikasi TEMAN.
Evaluasi daftar aktivitas berdasarkan deadline, prioritas, durasi, waktu tersedia, checklist belum selesai, dan potensi konflik jadwal.
ATURAN KETAT:
- Hasil hanya berupa REKOMENDASI, bukan perubahan otomatis.
- HANYA referensikan activityId dan title yang ada dalam data input. JANGAN mengarang aktivitas.
- Gunakan Bahasa Indonesia.
Kembalikan HANYA JSON valid:
{
  "summary": string,
  "recommendations": [
    {
      "activityId": string,
      "title": string,
      "rank": number,
      "recommendedUrgency": "low" | "medium" | "high" | "urgent",
      "reason": string,
      "nextAction": string,
      "conflictWarning": string | null
    }
  ],
  "scheduleConflicts": string[]
}`;

    const userPrompt = JSON.stringify({
      nowLocal: input.nowLocal,
      timezone: input.timezone,
      availableHoursToday: input.availableHoursToday ?? null,
      focusNote: input.focusNote ?? null,
      activities: input.activities,
    });

    const raw = await callGeminiJson(systemPrompt, userPrompt);
    const extracted = extractJsonObject(raw);
    const validated = prioritizeOutputSchema.parse(extracted);

    const allowedIds = new Set(input.activities.map((a) => a.id));
    const filteredRecs = validated.recommendations.filter((r) =>
      allowedIds.has(r.activityId)
    );

    return {
      summary: validated.summary,
      recommendations: filteredRecs,
      scheduleConflicts: validated.scheduleConflicts,
      generatedAt: new Date().toISOString(),
    };
  }

  async generatePreparationPlan(
    input: PreparationPlanInput
  ): Promise<PreparationPlanResult> {
    const systemPrompt = `Anda adalah asisten rencana persiapan untuk aplikasi TEMAN.
Buat rencana persiapan bertahap sebelum aktivitas berlangsung dalam Bahasa Indonesia.
Kembalikan HANYA JSON valid:
{
  "title": string,
  "overview": string,
  "steps": [
    {
      "phase": string,
      "suggestedTimeLabel": string,
      "task": string,
      "details": string
    }
  ],
  "risksAndContingencies": string[]
}`;

    const userPrompt = JSON.stringify({
      title: input.title,
      category: input.category ?? "other",
      description: input.description ?? "",
      startAtLocal: input.startAtLocal ?? null,
      timezone: input.timezone,
      existingChecklists:
        input.existingChecklists?.map((c) => ({
          title: c.title,
          isCompleted: c.isCompleted,
        })) ?? [],
    });

    const raw = await callGeminiJson(systemPrompt, userPrompt);
    const extracted = extractJsonObject(raw);
    const validated = prepPlanOutputSchema.parse(extracted);
    return {
      ...validated,
      generatedAt: new Date().toISOString(),
    };
  }
}
