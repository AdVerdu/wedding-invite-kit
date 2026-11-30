import { describe, expect, it } from "vitest";
import type { Content, ContentSection, RsvpSection, Section } from "./types";
import { validateContentSet } from "./validate-set";

const date = "2027-06-12T17:00:00+02:00";

const story = (): ContentSection => ({
  id: "story",
  blocks: [{ type: "text", text: "Hello." }],
});

const rsvp = (overrides: Partial<RsvpSection> = {}): RsvpSection => ({
  id: "rsvp",
  type: "rsvp",
  title: "RSVP",
  ...overrides,
});

const content = (sections: Section[]): Content => ({
  version: 1,
  couple: { names: ["Ana", "Luis"] },
  event: { date },
  sections,
});

const configured = (): RsvpSection =>
  rsvp({
    tallyUrl: "https://tally.so/embed/abc123",
    nameFieldId: "field_123",
  });

const unconfigured = (): RsvpSection => rsvp();

const set = (esSections: Section[], enSections: Section[]) => ({
  es: content(esSections),
  en: content(enSections),
});

const errorCodes = (result: ReturnType<typeof validateContentSet>): string[] =>
  result.ok ? [] : result.errors.map((error) => error.code);

describe("validateContentSet", () => {
  it("accepts a configured language and a language without a form", () => {
    const result = validateContentSet(set([story(), configured()], [story(), unconfigured()]));

    expect(result.ok).toBe(true);
  });

  it("accepts the same form configuration in every language", () => {
    const result = validateContentSet(set([story(), configured()], [story(), configured()]));

    expect(result.ok).toBe(true);
  });

  it("requires at least one configured form", () => {
    const result = validateContentSet(set([story(), unconfigured()], [story(), unconfigured()]));

    expect(errorCodes(result)).toContain("rsvp_none_configured");
  });

  it("requires the same RSVP id", () => {
    const result = validateContentSet(
      set([story(), configured()], [story(), rsvp({ id: "confirm" })]),
    );

    expect(errorCodes(result)).toContain("rsvp_id_mismatch");
  });

  it("requires the same RSVP position", () => {
    const result = validateContentSet(set([story(), configured()], [configured(), story()]));

    expect(errorCodes(result)).toContain("rsvp_position_mismatch");
  });

  it("reports a missing RSVP section defensively", () => {
    const result = validateContentSet(set([story(), configured()], [story()]));

    expect(errorCodes(result)).toContain("rsvp_missing");
  });
});
