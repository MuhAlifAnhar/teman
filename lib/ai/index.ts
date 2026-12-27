import { HuggingFaceAiProvider } from "./huggingface";
import type { AiProvider } from "./provider";

let cachedProvider: AiProvider | null = null;

/**
 * Factory provider AI modular agar model/provider dapat diganti
 * tanpa mengubah Route Handlers atau UI.
 */
export function getAiProvider(): AiProvider {
  if (!cachedProvider) {
    cachedProvider = new HuggingFaceAiProvider();
  }
  return cachedProvider;
}

export * from "./provider";
