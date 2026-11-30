import { describe, expect, it } from "vitest";
import enYaml from "./__fixtures__/content.en.yaml?raw";
import esYaml from "./__fixtures__/content.es.yaml?raw";
import fullYaml from "./__fixtures__/content.full.es.yaml?raw";
import { normalizeLanguage } from "./languages";
import { parseContentYaml } from "./parse";
import { isRsvpSection } from "./sections";
import { validateContent } from "./validate";
import { validateContentSet } from "./validate-set";

const parseAndValidate = (source: string) => {
  const parsed = parseContentYaml(source);
  if (!parsed.ok) {
    return parsed;
  }
  return validateContent(parsed.value);
};

const fixtures = [
  {
    language: "es",
    source: esYaml,
    order: ["story", "venue", "rsvp", "hotels", "faq"],
  },
  {
    language: "en",
    source: enYaml,
    order: ["story", "venue", "rsvp", "hotels", "faq"],
  },
] as const;

describe("content fixtures", () => {
  it.each(fixtures)("parses and validates the $language fixture", ({ source, order }) => {
    const result = parseAndValidate(source);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.sections.map((section) => section.id)).toEqual(order);
      expect(result.value.sections.some((section) => section.id === "rsvp")).toBe(true);
    }
  });

  it("keeps ES configured and EN valid without a Tally form", () => {
    const es = parseAndValidate(esYaml);
    const en = parseAndValidate(enYaml);

    expect(es.ok).toBe(true);
    expect(en.ok).toBe(true);
    if (!es.ok || !en.ok) {
      return;
    }

    const esRsvp = es.value.sections.find(isRsvpSection);
    const enRsvp = en.value.sections.find(isRsvpSection);
    expect(esRsvp?.tallyUrl).toBe("https://tally.so/embed/example");
    expect(esRsvp?.nameFieldId).toBe("field_example");
    expect(enRsvp?.tallyUrl).toBeUndefined();
    expect(enRsvp?.nameFieldId).toBeUndefined();
    expect(validateContentSet({ es: es.value, en: en.value }).ok).toBe(true);
  });

  it("carries the per-language countdown copy", () => {
    const es = parseAndValidate(esYaml);
    const en = parseAndValidate(enYaml);

    expect(es.ok).toBe(true);
    expect(en.ok).toBe(true);
    if (!es.ok || !en.ok) {
      return;
    }

    expect(es.value.event.countdown).toEqual({
      labels: { days: "Días", hours: "Horas", minutes: "Minutos" },
      completed: "Gracias por acompañarnos",
    });
    expect(en.value.event.countdown).toEqual({
      labels: { days: "Days", hours: "Hours", minutes: "Minutes" },
      completed: "Thank you for being with us",
    });
  });

  it("preserves the inline RSVP position", () => {
    const result = parseAndValidate(esYaml);

    expect(result.ok).toBe(true);
    if (result.ok) {
      const ids = result.value.sections.map((section) => section.id);
      expect(ids.indexOf("rsvp")).toBe(2);
    }
  });

  it("parses the full renderer fixture with every block type", () => {
    const result = parseAndValidate(fullYaml);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.sectionNumbers).toBe(true);
      expect(result.value.sections.map((section) => section.id)).toEqual([
        "story",
        "details",
        "schedule",
        "links",
        "rsvp",
        "faq",
        "gifts",
      ]);
      const blockTypes = result.value.sections.flatMap((section) =>
        isRsvpSection(section) ? [] : section.blocks.map((block) => block.type),
      );
      expect(blockTypes).toEqual(["paragraphs", "text", "list", "links", "faq", "text"]);
      const gifts = result.value.sections.find((section) => section.id === "gifts");
      expect(JSON.stringify(gifts)).toContain("IBAN XX00 0000 0000 0000 0000");
      expect(result.value.sections.find(isRsvpSection)?.tallyUrl).toBe(
        "https://tally.so/embed/examplefull",
      );
    }
  });

  it("falls back to Spanish for an unknown language", () => {
    expect(normalizeLanguage("fr")).toBe("es");
  });
});
