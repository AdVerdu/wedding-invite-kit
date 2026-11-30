import { describe, expect, it } from "vitest";
import { parseTallyEvent, tallyAttendanceFromEvent, tallyNameFromEvent } from "./events";

const formId = "abc123";
const fieldId = "field_name";

const submission = (overrides: Record<string, unknown> = {}) => ({
  event: "Tally.FormSubmitted",
  payload: {
    formId,
    fields: [
      { id: "field_email", answer: { value: "guest@example.com" } },
      { id: fieldId, answer: { value: "  Alex  " } },
    ],
    ...overrides,
  },
});

const message = (data: unknown, origin = "https://tally.so") => ({ origin, data });

describe("parseTallyEvent", () => {
  it("parses JSON strings and objects", () => {
    expect(parseTallyEvent(JSON.stringify(submission()))).toEqual(submission());
    expect(parseTallyEvent(submission())).toEqual(submission());
  });

  it("ignores malformed data", () => {
    expect(parseTallyEvent("{")).toBeNull();
    expect(parseTallyEvent("hello")).toBeNull();
    expect(parseTallyEvent(null)).toBeNull();
    expect(parseTallyEvent({ event: 1 })).toBeNull();
  });
});

describe("tallyAttendanceFromEvent", () => {
  const attendanceField = "field_attendance";
  const accepted = ["Yes, with pleasure!"];
  const declined = ["Regretfully decline"];
  const withChoice = (value: unknown) =>
    submission({
      fields: [
        { id: fieldId, answer: { value: "Alex" } },
        { id: attendanceField, answer: { value } },
      ],
    });

  it("classifies accepted and declined choices, ignoring case and spacing", () => {
    expect(
      tallyAttendanceFromEvent(
        message(withChoice("  yes, WITH pleasure!  ")),
        formId,
        attendanceField,
        accepted,
        declined,
      ),
    ).toBe("accepted");
    expect(
      tallyAttendanceFromEvent(
        message(withChoice("Regretfully decline")),
        formId,
        attendanceField,
        accepted,
        declined,
      ),
    ).toBe("declined");
  });

  it("returns unknown for a missing or unrecognized choice", () => {
    expect(
      tallyAttendanceFromEvent(message(submission()), formId, attendanceField, accepted, declined),
    ).toBe("unknown");
    expect(
      tallyAttendanceFromEvent(
        message(withChoice("Maybe")),
        formId,
        attendanceField,
        accepted,
        declined,
      ),
    ).toBe("unknown");
  });

  it("rejects wrong origin, event, or form", () => {
    expect(
      tallyAttendanceFromEvent(
        message(withChoice("Yes, with pleasure!"), "https://example.com"),
        formId,
        attendanceField,
        accepted,
        declined,
      ),
    ).toBeNull();
    expect(
      tallyAttendanceFromEvent(
        message({ ...withChoice("Yes, with pleasure!"), event: "Tally.FormLoaded" }),
        formId,
        attendanceField,
        accepted,
        declined,
      ),
    ).toBeNull();
    expect(
      tallyAttendanceFromEvent(
        message(withChoice("Yes, with pleasure!")),
        "otherForm",
        attendanceField,
        accepted,
        declined,
      ),
    ).toBeNull();
  });
});

describe("tallyNameFromEvent", () => {
  it("extracts and trims the configured name field", () => {
    expect(tallyNameFromEvent(message(JSON.stringify(submission())), formId, fieldId)).toEqual({
      kind: "name",
      name: "Alex",
    });
  });

  it("accepts object payloads", () => {
    expect(tallyNameFromEvent(message(submission()), formId, fieldId)).toEqual({
      kind: "name",
      name: "Alex",
    });
  });

  it("rejects wrong origin, event, or form", () => {
    expect(tallyNameFromEvent(message(submission(), "https://example.com"), formId, fieldId)).toBe(
      null,
    );
    expect(
      tallyNameFromEvent(message({ ...submission(), event: "Tally.FormLoaded" }), formId, fieldId),
    ).toBeNull();
    expect(tallyNameFromEvent(message(submission()), "otherForm", fieldId)).toBeNull();
    expect(tallyNameFromEvent(message(submission({ formId: "otherForm" })), formId, fieldId)).toBe(
      null,
    );
    expect(tallyNameFromEvent(message(submission({ formId: undefined })), formId, fieldId)).toBe(
      null,
    );
  });

  it("returns no_name for a missing, empty, or invalid name field", () => {
    expect(tallyNameFromEvent(message(submission({ fields: [] })), formId, fieldId)).toEqual({
      kind: "no_name",
    });
    expect(
      tallyNameFromEvent(
        message(submission({ fields: [{ id: fieldId, answer: { value: " " } }] })),
        formId,
        fieldId,
      ),
    ).toEqual({ kind: "no_name" });
    expect(
      tallyNameFromEvent(
        message(submission({ fields: [{ id: fieldId, answer: { value: 7 } }] })),
        formId,
        fieldId,
      ),
    ).toEqual({ kind: "no_name" });
  });

  it("ignores malformed payloads", () => {
    expect(
      tallyNameFromEvent(
        message(JSON.stringify({ event: "Tally.FormSubmitted" })),
        formId,
        fieldId,
      ),
    ).toBeNull();
    expect(
      tallyNameFromEvent(
        message({ event: "Tally.FormSubmitted", payload: { formId, fields: "nope" } }),
        formId,
        fieldId,
      ),
    ).toBeNull();
  });
});
