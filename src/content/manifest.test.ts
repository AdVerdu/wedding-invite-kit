import { describe, expect, it } from "vitest";
import { buildContentManifest, parseContentManifest } from "./manifest";
import type { Content, RsvpSection, Section } from "./types";

const date = "2027-06-12T17:00:00+02:00";

const content = (rsvp: RsvpSection): Content => ({
  version: 1,
  couple: { names: ["Ana", "Luis"] },
  event: { date },
  sections: [rsvp],
});

const configured: RsvpSection = {
  id: "rsvp",
  type: "rsvp",
  tallyUrl: "https://tally.so/embed/abc123",
  nameFieldId: "field_123",
};

const unconfigured: RsvpSection = { id: "rsvp", type: "rsvp" };

const set = (es: Section, en: Section) => ({
  es: content(es as RsvpSection),
  en: content(en as RsvpSection),
});

describe("content manifest", () => {
  it("builds only version, languages, and RSVP booleans", () => {
    const manifest = buildContentManifest(set(configured, unconfigured));

    expect(manifest).toEqual({
      version: 1,
      languages: ["es", "en"],
      rsvp: { es: true, en: false },
    });
    expect(JSON.stringify(manifest)).not.toContain("tally");
    expect(JSON.stringify(manifest)).not.toContain("field");
    expect(JSON.stringify(manifest)).not.toContain("Ana");
  });

  it("parses a valid manifest", () => {
    expect(
      parseContentManifest({
        version: 1,
        languages: ["es", "en"],
        rsvp: { es: true, en: false },
      }),
    ).toEqual({
      ok: true,
      value: {
        version: 1,
        languages: ["es", "en"],
        rsvp: { es: true, en: false },
      },
    });
  });

  it("rejects unknown keys and wrong types", () => {
    expect(
      parseContentManifest({
        version: 1,
        languages: ["es", "en"],
        rsvp: { es: true, en: false },
        names: ["Ana", "Luis"],
      }).ok,
    ).toBe(false);
    expect(parseContentManifest({ version: 2 }).ok).toBe(false);
    expect(
      parseContentManifest({
        version: 1,
        languages: ["es", "en"],
        rsvp: { es: true, en: "no" },
      }).ok,
    ).toBe(false);
  });

  it("rejects missing or duplicate languages", () => {
    expect(
      parseContentManifest({
        version: 1,
        languages: ["es"],
        rsvp: { es: true, en: false },
      }).ok,
    ).toBe(false);
    expect(
      parseContentManifest({
        version: 1,
        languages: ["es", "en", "en"],
        rsvp: { es: true, en: false },
      }).ok,
    ).toBe(false);
  });

  it("rejects a manifest with no configured form", () => {
    const result = parseContentManifest({
      version: 1,
      languages: ["es", "en"],
      rsvp: { es: false, en: false },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain("At least one language must have an RSVP form.");
    }
  });
});
