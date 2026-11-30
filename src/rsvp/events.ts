export const TALLY_ORIGIN = "https://tally.so";
export const TALLY_SUBMITTED_EVENT = "Tally.FormSubmitted";

type MessageEventLike = {
  origin?: string;
  data?: unknown;
};

type TallyEvent = {
  event: string;
  payload: unknown;
};

export type TallyNameResult = { kind: "name"; name: string } | { kind: "no_name" };
export type TallyAttendance = "accepted" | "declined" | "unknown";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function parseTallyEvent(data: unknown): TallyEvent | null {
  let value = data;
  if (typeof data === "string") {
    try {
      value = JSON.parse(data) as unknown;
    } catch {
      return null;
    }
  }

  if (!isRecord(value) || typeof value.event !== "string") {
    return null;
  }

  return { event: value.event, payload: value.payload };
}

const submittedFields = (event: MessageEventLike, expectedFormId: string): unknown[] | null => {
  if (event.origin !== TALLY_ORIGIN) {
    return null;
  }

  const parsed = parseTallyEvent(event.data);
  if (!parsed || parsed.event !== TALLY_SUBMITTED_EVENT) {
    return null;
  }

  const payload = parsed.payload;
  if (!isRecord(payload)) {
    return null;
  }

  if (payload.formId !== expectedFormId) {
    return null;
  }

  return Array.isArray(payload.fields) ? payload.fields : null;
};

const answerString = (field: unknown): string | null => {
  if (!isRecord(field) || !isRecord(field.answer)) {
    return null;
  }
  return typeof field.answer.value === "string" ? field.answer.value : null;
};

export function tallyNameFromEvent(
  event: MessageEventLike,
  expectedFormId: string,
  nameFieldId: string,
): TallyNameResult | null {
  const fields = submittedFields(event, expectedFormId);
  if (!fields) {
    return null;
  }

  const field = fields.find((entry) => isRecord(entry) && entry.id === nameFieldId);
  const value = answerString(field);
  if (value === null) {
    return { kind: "no_name" };
  }

  const name = value.trim();
  return name.length > 0 ? { kind: "name", name } : { kind: "no_name" };
}

const normalizeChoice = (value: string): string => value.trim().toLocaleLowerCase();

export function tallyAttendanceFromEvent(
  event: MessageEventLike,
  expectedFormId: string,
  fieldId: string,
  acceptedValues: readonly string[],
  declinedValues: readonly string[],
): TallyAttendance | null {
  const fields = submittedFields(event, expectedFormId);
  if (!fields) {
    return null;
  }

  const field = fields.find((entry) => isRecord(entry) && entry.id === fieldId);
  const value = answerString(field);
  if (value === null || value.trim().length === 0) {
    return "unknown";
  }

  const choice = normalizeChoice(value);
  if (acceptedValues.some((entry) => normalizeChoice(entry) === choice)) {
    return "accepted";
  }
  if (declinedValues.some((entry) => normalizeChoice(entry) === choice)) {
    return "declined";
  }
  return "unknown";
}
