export class AppError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, status = 400, code = "BAD_REQUEST", details?: unknown) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class ConfigMissingError extends AppError {
  public readonly missingKeys: string[];

  constructor(service: string, missingKeys: string[]) {
    super(
      `Konfigurasi ${service} belum lengkap di server. Environment variable yang diperlukan: ${missingKeys.join(", ")}.`,
      503,
      "CONFIG_MISSING",
      { service, missingKeys }
    );
    this.name = "ConfigMissingError";
    this.missingKeys = missingKeys;
  }
}

function getEnv(name: string): string | undefined {
  const val = process.env[name];
  if (!val) return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function getFirebaseAdminEnv() {
  const projectId =
    getEnv("FIREBASE_PROJECT_ID") ?? getEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID");
  const clientEmail = getEnv("FIREBASE_CLIENT_EMAIL");
  const privateKeyRaw = getEnv("FIREBASE_PRIVATE_KEY");
  const missing: string[] = [];
  if (!projectId) missing.push("NEXT_PUBLIC_FIREBASE_PROJECT_ID");
  if (!clientEmail) missing.push("FIREBASE_CLIENT_EMAIL");
  if (!privateKeyRaw) missing.push("FIREBASE_PRIVATE_KEY");

  if (missing.length > 0) {
    throw new ConfigMissingError("Firebase Admin SDK", missing);
  }

  return {
    projectId: projectId!,
    clientEmail: clientEmail!,
    privateKey: privateKeyRaw!.replace(/\\n/g, "\n"),
    storageBucket: getEnv("NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET"),
  };
}

export function getWhatsAppEnv() {
  const apiUrl = getEnv("WHATSAPP_API_URL");
  const apiKey = getEnv("WHATSAPP_API_KEY");
  const missing: string[] = [];
  if (!apiUrl) missing.push("WHATSAPP_API_URL");
  if (!apiKey) missing.push("WHATSAPP_API_KEY");
  if (missing.length > 0) {
    throw new ConfigMissingError("WhatsApp ApiWa", missing);
  }
  return {
    apiUrl: apiUrl!.replace(/\/+$/, ""),
    apiKey: apiKey!,
  };
}

export function getGeminiEnv() {
  const apiKey = getEnv("GEMINI_API_KEY");
  const primaryModel = getEnv("GEMINI_MODEL_ID") ?? "gemini-4-hydrogen";
  const fallbackRaw =
    getEnv("GEMINI_FALLBACK_MODELS") ??
    "gemini-3.6-flash,gemini-flash-latest,gemini-2.5-flash-lite";
  if (!apiKey) {
    throw new ConfigMissingError("Gemini AI", ["GEMINI_API_KEY"]);
  }
  const modelIds = Array.from(
    new Set(
      [
        primaryModel,
        ...fallbackRaw
          .split(",")
          .map((m) => m.trim())
          .filter(Boolean),
      ]
    )
  );
  return {
    apiKey,
    modelId: primaryModel,
    modelIds,
  };
}

export function getActiveAiProviderName(): "gemini" | "huggingface" {
  const explicit = getEnv("AI_PROVIDER")?.toLowerCase();
  if (explicit === "gemini" || explicit === "huggingface") {
    return explicit;
  }
  // Otomatis pakai Gemini jika GEMINI_API_KEY sudah diisi
  if (getEnv("GEMINI_API_KEY")) return "gemini";
  return "huggingface";
}

export function getHuggingFaceEnv() {
  const apiToken = getEnv("HUGGINGFACE_API_TOKEN");
  const modelId = getEnv("HUGGINGFACE_MODEL_ID");
  const missing: string[] = [];
  if (!apiToken) missing.push("HUGGINGFACE_API_TOKEN");
  if (!modelId) missing.push("HUGGINGFACE_MODEL_ID");
  if (missing.length > 0) {
    throw new ConfigMissingError("Hugging Face AI", missing);
  }
  return {
    apiToken: apiToken!,
    modelId: modelId!,
    baseUrl: (
      getEnv("HUGGINGFACE_API_BASE_URL") ?? "https://router.huggingface.co/v1"
    ).replace(/\/+$/, ""),
  };
}

export function getGoogleOAuthEnv() {
  const clientId = getEnv("GOOGLE_CLIENT_ID");
  const clientSecret = getEnv("GOOGLE_CLIENT_SECRET");
  const redirectUri = getEnv("GOOGLE_REDIRECT_URI");
  const missing: string[] = [];
  if (!clientId) missing.push("GOOGLE_CLIENT_ID");
  if (!clientSecret) missing.push("GOOGLE_CLIENT_SECRET");
  if (!redirectUri) missing.push("GOOGLE_REDIRECT_URI");
  if (missing.length > 0) {
    throw new ConfigMissingError("Google Calendar OAuth", missing);
  }
  return {
    clientId: clientId!,
    clientSecret: clientSecret!,
    redirectUri: redirectUri!,
    appUrl: (getEnv("NEXT_PUBLIC_APP_URL") ?? "http://localhost:3000").replace(
      /\/+$/,
      ""
    ),
  };
}

export function getEncryptionKeyEnv(): Buffer {
  const raw = getEnv("TOKEN_ENCRYPTION_KEY");
  if (!raw) {
    throw new ConfigMissingError("Enkripsi Token", ["TOKEN_ENCRYPTION_KEY"]);
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, "hex");
  }
  const b64 = Buffer.from(raw, "base64");
  if (b64.length === 32) {
    return b64;
  }
  throw new AppError(
    "TOKEN_ENCRYPTION_KEY harus berupa 32 byte dalam format hex (64 karakter) atau base64.",
    503,
    "CONFIG_INVALID"
  );
}

export function getSchedulerSecrets(): string[] {
  const secrets = [getEnv("SCHEDULER_SECRET"), getEnv("CRON_SECRET")].filter(
    (s): s is string => Boolean(s)
  );
  return secrets;
}

export function getAdminUids(): Set<string> {
  const raw = getEnv("ADMIN_UIDS");
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

export function getSystemEnvStatus(): Record<string, boolean> {
  return {
    firebaseClient: Boolean(
      getEnv("NEXT_PUBLIC_FIREBASE_API_KEY") &&
        getEnv("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN") &&
        getEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID") &&
        getEnv("NEXT_PUBLIC_FIREBASE_APP_ID")
    ),
    firebaseWebPushVapid: Boolean(
      getEnv("NEXT_PUBLIC_FIREBASE_VAPID_KEY") &&
        getEnv("NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID")
    ),
    firebaseAdmin: Boolean(
      (getEnv("FIREBASE_PROJECT_ID") ?? getEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID")) &&
        getEnv("FIREBASE_CLIENT_EMAIL") &&
        getEnv("FIREBASE_PRIVATE_KEY")
    ),
    whatsappApi: Boolean(getEnv("WHATSAPP_API_URL") && getEnv("WHATSAPP_API_KEY")),
    geminiAi: Boolean(getEnv("GEMINI_API_KEY")),
    huggingFaceAi: Boolean(
      getEnv("HUGGINGFACE_API_TOKEN") && getEnv("HUGGINGFACE_MODEL_ID")
    ),
    googleCalendarOAuth: Boolean(
      getEnv("GOOGLE_CLIENT_ID") &&
        getEnv("GOOGLE_CLIENT_SECRET") &&
        getEnv("GOOGLE_REDIRECT_URI")
    ),
    tokenEncryptionKey: Boolean(getEnv("TOKEN_ENCRYPTION_KEY")),
    schedulerSecret: Boolean(getEnv("SCHEDULER_SECRET") || getEnv("CRON_SECRET")),
  };
}
