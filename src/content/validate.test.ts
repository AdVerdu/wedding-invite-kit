import { describe, expect, it } from "vitest";
import { validateContent } from "./validate";

const content = {
  version: 1,
  couple: { names: ["Ana", "Luis"] },
  event: { date: "2027-06-12T17:00:00+02:00" },
  sections: [
    {
      id: "story",
      title: "Our story",
      blocks: [{ type: "text", text: "Hello." }],
    },
    {
      id: "rsvp",
      type: "rsvp",
      title: "RSVP",
      tallyUrl: "https://tally.so/embed/abc123",
      nameFieldId: "field_123",
    },
    {
      id: "links",
      blocks: [
        {
          type: "links",
          items: [{ label: "Venue", href: "https://example.com/venue" }],
        },
      ],
    },
  ],
};

const errorCodes = (result: ReturnType<typeof validateContent>): string[] =>
  result.ok ? [] : result.errors.map((error) => error.code);

const rsvpSection = content.sections[1];

describe("validateContent", () => {
  it("accepts a full document and preserves order", () => {
    const result = validateContent(content);

    expect(result).toEqual({ ok: true, value: content });
    if (result.ok) {
      expect(result.value.sections.map((section) => section.id)).toEqual([
        "story",
        "rsvp",
        "links",
      ]);
    }
  });

  it("rejects non-object documents", () => {
    expect(errorCodes(validateContent([]))).toContain("expected_mapping");
  });

  it("reports missing mandatory fields", () => {
    expect(errorCodes(validateContent({ ...content, couple: undefined }))).toContain("missing");
    expect(errorCodes(validateContent({ ...content, couple: {} }))).toContain("missing");
    expect(errorCodes(validateContent({ ...content, event: undefined }))).toContain("missing");
    expect(errorCodes(validateContent({ ...content, event: {} }))).toContain("missing");
    expect(errorCodes(validateContent({ ...content, sections: undefined }))).toContain("missing");
  });

  it("requires a valid version", () => {
    expect(errorCodes(validateContent({ ...content, version: undefined }))).toContain("missing");
    expect(errorCodes(validateContent({ ...content, version: 2 }))).toContain("unexpected_type");
  });

  it("accepts an optional section numbering boolean", () => {
    const enabled = validateContent({ ...content, sectionNumbers: true });
    const disabled = validateContent({ ...content, sectionNumbers: false });

    expect(enabled.ok).toBe(true);
    expect(disabled.ok).toBe(true);
    if (enabled.ok) {
      expect(enabled.value.sectionNumbers).toBe(true);
    }
    if (disabled.ok) {
      expect(disabled.value.sectionNumbers).toBe(false);
    }
  });

  it("rejects a non-boolean section numbering value", () => {
    expect(errorCodes(validateContent({ ...content, sectionNumbers: "yes" }))).toContain(
      "unexpected_type",
    );
    expect(errorCodes(validateContent({ ...content, sectionNumbers: 1 }))).toContain(
      "unexpected_type",
    );
  });

  it("requires exactly two names, non-empty", () => {
    expect(
      errorCodes(validateContent({ ...content, couple: { names: ["Ana", "Luis", "Sol"] } })),
    ).toContain("invalid_length");
    expect(errorCodes(validateContent({ ...content, couple: { names: ["Ana", " "] } }))).toContain(
      "empty_string",
    );
  });

  it("requires an ISO date-time with offset and rejects date-only values", () => {
    expect(errorCodes(validateContent({ ...content, event: { date: "2027-06-12" } }))).toContain(
      "invalid_date",
    );
    expect(
      errorCodes(validateContent({ ...content, event: { date: "2027-06-12T17:00:00" } })),
    ).toContain("invalid_date");
  });

  it("accepts an optional countdown block", () => {
    const countdown = {
      labels: { days: "Días", hours: "Horas", minutes: "Minutos" },
      completed: "Gracias por acompañarnos",
    };
    const result = validateContent({
      ...content,
      event: { ...content.event, countdown },
    });

    expect(result).toEqual({
      ok: true,
      value: { ...content, event: { ...content.event, countdown } },
    });
  });

  it("rejects invalid countdown blocks", () => {
    const countdown = {
      labels: { days: "Días", hours: "Horas", minutes: "Minutos" },
      completed: "Gracias por acompañarnos",
    };
    const codesFor = (value: unknown) =>
      errorCodes(
        validateContent({
          ...content,
          event: { ...content.event, countdown: value },
        }),
      );

    expect(codesFor("not-an-object")).toContain("expected_mapping");
    expect(codesFor({ labels: countdown.labels })).toContain("missing");
    expect(codesFor({ completed: countdown.completed })).toContain("missing");
    expect(codesFor({ ...countdown, completed: " " })).toContain("empty_string");
    expect(codesFor({ ...countdown, labels: { ...countdown.labels, days: " " } })).toContain(
      "empty_string",
    );
    expect(codesFor({ ...countdown, labels: { days: "Días", hours: "Horas" } })).toContain(
      "missing",
    );
    expect(codesFor({ ...countdown, labels: { ...countdown.labels, extra: "x" } })).toContain(
      "unknown_key",
    );
    expect(codesFor({ ...countdown, extra: true })).toContain("unknown_key");
  });

  it("requires a non-empty sections array", () => {
    expect(errorCodes(validateContent({ ...content, sections: [] }))).toContain("empty_array");
    expect(errorCodes(validateContent({ ...content, sections: {} }))).toContain("unexpected_type");
  });

  it("requires exactly one RSVP section", () => {
    expect(
      errorCodes(
        validateContent({
          ...content,
          sections: content.sections.filter((section) => section.id !== "rsvp"),
        }),
      ),
    ).toContain("rsvp_missing");

    expect(
      errorCodes(validateContent({ ...content, sections: [...content.sections, rsvpSection] })),
    ).toContain("rsvp_multiple");
  });

  it("rejects duplicate section ids", () => {
    expect(
      errorCodes(
        validateContent({
          ...content,
          sections: [...content.sections, { ...content.sections[0], id: "story" }],
        }),
      ),
    ).toContain("duplicate_id");
  });

  it("rejects unknown section types", () => {
    expect(
      errorCodes(
        validateContent({
          ...content,
          sections: content.sections.map((section) =>
            section.id === "story" ? { ...section, type: "faq" } : section,
          ),
        }),
      ),
    ).toContain("invalid_section_type");
  });

  it("accepts an RSVP section without a Tally form", () => {
    const result = validateContent({
      ...content,
      sections: content.sections.map((section) =>
        section.id === "rsvp" ? { id: "rsvp", type: "rsvp", title: "RSVP" } : section,
      ),
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.sections[1]).toEqual({
        id: "rsvp",
        type: "rsvp",
        title: "RSVP",
      });
    }
  });

  it("rejects only one of tallyUrl and nameFieldId", () => {
    expect(
      errorCodes(
        validateContent({
          ...content,
          sections: content.sections.map((section) =>
            section.id === "rsvp" ? { ...section, nameFieldId: undefined } : section,
          ),
        }),
      ),
    ).toContain("rsvp_pair");

    expect(
      errorCodes(
        validateContent({
          ...content,
          sections: content.sections.map((section) =>
            section.id === "rsvp" ? { ...section, tallyUrl: undefined } : section,
          ),
        }),
      ),
    ).toContain("rsvp_pair");
  });

  it("rejects Tally share URLs", () => {
    expect(
      errorCodes(
        validateContent({
          ...content,
          sections: content.sections.map((section) =>
            section.id === "rsvp" ? { ...section, tallyUrl: "https://tally.so/r/abc123" } : section,
          ),
        }),
      ),
    ).toContain("invalid_url");
  });

  it("validates RSVP URL and name field id", () => {
    expect(
      errorCodes(
        validateContent({
          ...content,
          sections: content.sections.map((section) =>
            section.id === "rsvp" ? { ...section, tallyUrl: "https://example.com" } : section,
          ),
        }),
      ),
    ).toContain("invalid_url");
    expect(
      errorCodes(
        validateContent({
          ...content,
          sections: content.sections.map((section) =>
            section.id === "rsvp" ? { ...section, tallyUrl: "http://tally.so/embed/abc" } : section,
          ),
        }),
      ),
    ).toContain("invalid_url");
    expect(
      errorCodes(
        validateContent({
          ...content,
          sections: content.sections.map((section) =>
            section.id === "rsvp" ? { ...section, nameFieldId: " " } : section,
          ),
        }),
      ),
    ).toContain("empty_string");
  });

  it("accepts attendance mapping and content-driven messages", () => {
    const attendance = {
      fieldId: "field_attendance",
      acceptedValues: ["Yes, with pleasure!"],
      declinedValues: ["Regretfully decline"],
    };
    const messages = {
      accepted: "¡Qué alegría, {name}! 🥂",
      declined: "Te echaremos de menos, {name}. 🤍",
      generic: "Gracias por responder. ✨",
    };
    const result = validateContent({
      ...content,
      sections: content.sections.map((section) =>
        section.id === "rsvp" ? { ...section, attendance, messages } : section,
      ),
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.sections[1]).toMatchObject({ attendance, messages });
    }
  });

  it("rejects invalid attendance mappings", () => {
    const sectionWith = (attendance: unknown) =>
      validateContent({
        ...content,
        sections: content.sections.map((section) =>
          section.id === "rsvp" ? { ...section, attendance } : section,
        ),
      });

    expect(errorCodes(sectionWith({ acceptedValues: ["Yes"], declinedValues: ["No"] }))).toContain(
      "missing",
    );
    expect(
      errorCodes(
        sectionWith({
          fieldId: "field_attendance",
          acceptedValues: [],
          declinedValues: ["No"],
        }),
      ),
    ).toContain("empty_array");
    expect(
      errorCodes(
        sectionWith({
          fieldId: "field_attendance",
          acceptedValues: ["Yes"],
          declinedValues: ["Yes"],
        }),
      ),
    ).toContain("invalid_rsvp_attendance");
    expect(
      errorCodes(
        sectionWith({
          fieldId: "field_attendance",
          acceptedValues: ["Yes"],
          declinedValues: ["No"],
          extra: true,
        }),
      ),
    ).toContain("unknown_key");
  });

  it("requires a form when attendance mapping is present", () => {
    const result = validateContent({
      ...content,
      sections: content.sections.map((section) =>
        section.id === "rsvp"
          ? {
              id: "rsvp",
              type: "rsvp",
              attendance: {
                fieldId: "field_attendance",
                acceptedValues: ["Yes"],
                declinedValues: ["No"],
              },
            }
          : section,
      ),
    });

    expect(errorCodes(result)).toContain("rsvp_pair");
  });

  it("rejects invalid messages", () => {
    const result = validateContent({
      ...content,
      sections: content.sections.map((section) =>
        section.id === "rsvp" ? { ...section, messages: { accepted: " " } } : section,
      ),
    });

    expect(errorCodes(result)).toContain("empty_string");
  });

  it("rejects blocks inside the RSVP section", () => {
    expect(
      errorCodes(
        validateContent({
          ...content,
          sections: content.sections.map((section) =>
            section.id === "rsvp" ? { ...section, blocks: [] } : section,
          ),
        }),
      ),
    ).toContain("rsvp_blocks");
  });

  it("rejects unknown keys at every level", () => {
    expect(errorCodes(validateContent({ ...content, extra: true }))).toContain("unknown_key");
    expect(
      errorCodes(
        validateContent({
          ...content,
          sections: content.sections.map((section) =>
            section.id === "story" ? { ...section, extra: true } : section,
          ),
        }),
      ),
    ).toContain("unknown_key");

    expect(
      errorCodes(
        validateContent({
          ...content,
          sections: content.sections.map((section) =>
            section.id === "story"
              ? { ...section, blocks: [{ type: "text", text: "Hi", extra: true }] }
              : section,
          ),
        }),
      ),
    ).toContain("unknown_key");
  });

  it("rejects empty generic sections", () => {
    expect(
      errorCodes(
        validateContent({
          ...content,
          sections: content.sections.map((section) =>
            section.id === "story" ? { ...section, blocks: [] } : section,
          ),
        }),
      ),
    ).toContain("empty_array");
  });
});
