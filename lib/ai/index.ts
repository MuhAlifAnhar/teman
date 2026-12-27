import { GeminiAiProvider } from "./gemini";
import type { AiProvider } from "./provider";

let cachedProvider: AiProvider | null = null;

/**
 * Factory provider AI modular menggunakan Google Gemini API.
 */
export function getAiProvider(): AiProvider {
  if (!cachedProvider) {
    cachedProvider = new GeminiAiProvider();
  }
  return cachedProvider;
}

export * from "./provider";
