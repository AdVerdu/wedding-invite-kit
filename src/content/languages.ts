import type { SupportedLanguage } from "./types";

export const DEFAULT_LANGUAGE: SupportedLanguage = "es";
export const SUPPORTED_LANGUAGES = ["es", "en"] as const;

const supportedLanguages = new Set<string>(SUPPORTED_LANGUAGES);

export function normalizeLanguage(input: string | null | undefined): SupportedLanguage {
  const normalized = input?.trim().toLowerCase();
  if (normalized && supportedLanguages.has(normalized)) {
    return normalized as SupportedLanguage;
  }
  return DEFAULT_LANGUAGE;
}

export function contentFileName(language: SupportedLanguage): string {
  return `content.${language}.yaml`;
}
