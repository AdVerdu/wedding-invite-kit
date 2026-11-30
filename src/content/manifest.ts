import { SUPPORTED_LANGUAGES } from "./languages";
import type { SupportedLanguage } from "./types";
import { type ContentSet, hasConfiguredRsvp } from "./validate-set";

export type ContentManifest = {
  version: 1;
  languages: SupportedLanguage[];
  rsvp: Record<SupportedLanguage, boolean>;
};

export type ManifestResult = { ok: true; value: ContentManifest } | { ok: false; errors: string[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const supportedLanguage = (value: unknown): value is SupportedLanguage =>
  value === "es" || value === "en";

export function buildContentManifest(set: ContentSet): ContentManifest {
  const languages = [...SUPPORTED_LANGUAGES];
  return {
    version: 1,
    languages,
    rsvp: {
      es: hasConfiguredRsvp(set.es),
      en: hasConfiguredRsvp(set.en),
    },
  };
}

export function parseContentManifest(value: unknown): ManifestResult {
  if (!isRecord(value)) {
    return { ok: false, errors: ["The manifest must be a JSON object."] };
  }

  const errors: string[] = [];
  const rsvpValues: Record<SupportedLanguage, boolean> = { es: false, en: false };
  const allowedKeys = new Set(["version", "languages", "rsvp"]);
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) {
      errors.push(`Unknown key "${key}".`);
    }
  }

  if (value.version !== 1) {
    errors.push('"version" must be 1.');
  }

  const languages = value.languages;
  if (!Array.isArray(languages)) {
    errors.push('"languages" must be an array.');
  } else {
    const seen = new Set<string>();
    for (const language of languages) {
      if (!supportedLanguage(language)) {
        errors.push(`Unknown language "${String(language)}".`);
        continue;
      }
      if (seen.has(language)) {
        errors.push(`Duplicate language "${language}".`);
      }
      seen.add(language);
    }
    for (const language of SUPPORTED_LANGUAGES) {
      if (!seen.has(language)) {
        errors.push(`Missing language "${language}".`);
      }
    }
  }

  const rsvp = value.rsvp;
  if (!isRecord(rsvp)) {
    errors.push('"rsvp" must be an object.');
  } else {
    const seen = new Set<string>();
    for (const key of Object.keys(rsvp)) {
      if (!supportedLanguage(key)) {
        errors.push(`Unknown RSVP language "${key}".`);
        continue;
      }
      seen.add(key);
      if (typeof rsvp[key] !== "boolean") {
        errors.push(`"rsvp.${key}" must be a boolean.`);
      } else {
        rsvpValues[key] = rsvp[key];
      }
    }
    for (const language of SUPPORTED_LANGUAGES) {
      if (!seen.has(language)) {
        errors.push(`Missing "rsvp.${language}".`);
      }
    }
    if (!SUPPORTED_LANGUAGES.some((language) => rsvp[language] === true)) {
      errors.push("At least one language must have an RSVP form.");
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      version: 1,
      languages: [...SUPPORTED_LANGUAGES],
      rsvp: rsvpValues,
    },
  };
}
