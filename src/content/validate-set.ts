import { type ContentError, err, ok, type Result } from "./errors";
import { SUPPORTED_LANGUAGES } from "./languages";
import { isConfiguredRsvpSection, isRsvpSection } from "./sections";
import type { Content, RsvpSection, SupportedLanguage } from "./types";

export type ContentSet = Record<SupportedLanguage, Content>;

type RsvpEntry = {
  language: SupportedLanguage;
  index: number;
  section: RsvpSection | undefined;
};

const failure = (path: string, code: ContentError["code"], message: string): ContentError => ({
  path,
  code,
  message,
});

export function hasConfiguredRsvp(content: Content): boolean {
  return content.sections.some(
    (section) => isRsvpSection(section) && isConfiguredRsvpSection(section),
  );
}

export function validateContentSet(set: ContentSet): Result<ContentSet> {
  const errors: ContentError[] = [];
  const entries: RsvpEntry[] = SUPPORTED_LANGUAGES.map((language) => {
    const sections = set[language].sections;
    const index = sections.findIndex(isRsvpSection);
    const section = index >= 0 ? sections[index] : undefined;
    return {
      language,
      index,
      section: section !== undefined && isRsvpSection(section) ? section : undefined,
    };
  });

  for (const entry of entries) {
    if (entry.section === undefined) {
      errors.push(
        failure(
          `$.languages.${entry.language}.sections`,
          "rsvp_missing",
          `The ${entry.language} content must have exactly one RSVP section.`,
        ),
      );
    }
  }

  if (!entries.some((entry) => entry.section && isConfiguredRsvpSection(entry.section))) {
    errors.push(
      failure(
        "$.languages",
        "rsvp_none_configured",
        "At least one language must configure a Tally form.",
      ),
    );
  }

  const base = entries.find((entry) => entry.section !== undefined);
  if (base?.section) {
    for (const entry of entries) {
      if (entry.section === undefined) {
        continue;
      }
      if (entry.index !== base.index) {
        errors.push(
          failure(
            `$.languages.${entry.language}.sections[${entry.index}]`,
            "rsvp_position_mismatch",
            `The RSVP section must be at index ${base.index} in every language.`,
          ),
        );
      }
      if (entry.section.id !== base.section.id) {
        errors.push(
          failure(
            `$.languages.${entry.language}.sections[${entry.index}].id`,
            "rsvp_id_mismatch",
            `The RSVP section id must be "${base.section.id}" in every language.`,
          ),
        );
      }
    }
  }

  return errors.length > 0 ? err(errors) : ok(set);
}
