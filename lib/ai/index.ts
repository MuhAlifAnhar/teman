import { getActiveAiProviderName } from "../env";
import { GeminiAiProvider } from "./gemini";
import { HuggingFaceAiProvider } from "./huggingface";
import type { AiProvider } from "./provider";

let cachedProvider: AiProvider | null = null;
let cachedName: string | null = null;

/**
 * Factory provider AI modular — otomatis memilih Gemini jika GEMINI_API_KEY
 * terisi (atau AI_PROVIDER=gemini), jika tidak menggunakan Hugging Face.
 */
export function getAiProvider(): AiProvider {
  const target = getActiveAiProviderName();
  if (!cachedProvider || cachedName !== target) {
    cachedProvider =
      target === "gemini" ? new GeminiAiProvider() : new HuggingFaceAiProvider();
    cachedName = target;
  }
  return cachedProvider;
}

export * from "./provider";
