import { validateBlocks } from "./blocks";
import { type ContentError, err, ok, type Result } from "./errors";
import type {
  Content,
  ContentSection,
  CountdownContent,
  CountdownLabels,
  RsvpAttendance,
  RsvpMessages,
  RsvpSection,
  Section,
} from "./types";
import { isTallyUrl } from "./url";

type RecordValue = Record<string, unknown>;

const TOP_LEVEL_KEYS = ["version", "sectionNumbers", "couple", "event", "sections"] as const;
const ISO_DATE_TIME_WITH_OFFSET =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;

const isRecord = (value: unknown): value is RecordValue =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const failure = (path: string, code: ContentError["code"], message: string): ContentError => ({
  path,
  code,
  message,
});

const unknownKeys = (
  value: RecordValue,
  allowed: readonly string[],
  path: string,
): ContentError[] => {
  const allowedKeys = new Set(allowed);
  return Object.keys(value)
    .filter((key) => !allowedKeys.has(key))
    .map((key) => failure(`${path}.${key}`, "unknown_key", `Unknown key "${key}".`));
};

const readString = (
  value: RecordValue,
  key: string,
  path: string,
  errors: ContentError[],
): string | undefined => {
  const field = value[key];
  if (field === undefined) {
    errors.push(failure(`${path}.${key}`, "missing", `Missing "${key}".`));
    return undefined;
  }
  if (!isNonEmptyString(field)) {
    errors.push(failure(`${path}.${key}`, "empty_string", `"${key}" must be a non-empty string.`));
    return undefined;
  }
  return field;
};

const readOptionalString = (
  value: RecordValue,
  key: string,
  path: string,
  errors: ContentError[],
): string | undefined => {
  const field = value[key];
  if (field === undefined) {
    return undefined;
  }
  if (!isNonEmptyString(field)) {
    errors.push(failure(`${path}.${key}`, "empty_string", `"${key}" must be a non-empty string.`));
    return undefined;
  }
  return field;
};

const readStringArray = (
  value: RecordValue,
  key: string,
  path: string,
  errors: ContentError[],
): string[] | undefined => {
  const field = value[key];
  if (field === undefined) {
    errors.push(failure(`${path}.${key}`, "missing", `Missing "${key}".`));
    return undefined;
  }
  if (!Array.isArray(field)) {
    errors.push(failure(`${path}.${key}`, "unexpected_type", `"${key}" must be an array.`));
    return undefined;
  }
  if (field.length === 0) {
    errors.push(failure(`${path}.${key}`, "empty_array", `"${key}" must not be empty.`));
    return undefined;
  }

  const valid = field.filter(isNonEmptyString);
  if (valid.length !== field.length) {
    errors.push(
      failure(`${path}.${key}`, "empty_string", `"${key}" must contain non-empty strings.`),
    );
    return undefined;
  }
  return valid;
};

const normalizeChoice = (value: string): string => value.trim().toLocaleLowerCase();

const validateAttendance = (value: unknown, path: string): Result<RsvpAttendance> => {
  if (!isRecord(value)) {
    return err([failure(path, "expected_mapping", "Expected an attendance object.")]);
  }

  const errors = unknownKeys(value, ["fieldId", "acceptedValues", "declinedValues"], path);
  const fieldId = readString(value, "fieldId", path, errors);
  const acceptedValues = readStringArray(value, "acceptedValues", path, errors);
  const declinedValues = readStringArray(value, "declinedValues", path, errors);

  if (acceptedValues !== undefined && declinedValues !== undefined) {
    const accepted = new Set(acceptedValues.map(normalizeChoice));
    const overlap = declinedValues.find((entry) => accepted.has(normalizeChoice(entry)));
    if (overlap !== undefined) {
      errors.push(
        failure(
          `${path}.declinedValues`,
          "invalid_rsvp_attendance",
          `"${overlap}" cannot be both accepted and declined.`,
        ),
      );
    }
  }

  if (errors.length > 0 || fieldId === undefined) {
    return err(errors);
  }
  return ok({
    fieldId,
    acceptedValues: acceptedValues as string[],
    declinedValues: declinedValues as string[],
  });
};

const validateMessages = (value: unknown, path: string): Result<RsvpMessages> => {
  if (!isRecord(value)) {
    return err([failure(path, "expected_mapping", "Expected a messages object.")]);
  }

  const errors = unknownKeys(value, ["accepted", "declined", "generic"], path);
  const accepted = readOptionalString(value, "accepted", path, errors);
  const declined = readOptionalString(value, "declined", path, errors);
  const generic = readOptionalString(value, "generic", path, errors);

  if (errors.length > 0) {
    return err(errors);
  }
  return ok({
    ...(accepted === undefined ? {} : { accepted }),
    ...(declined === undefined ? {} : { declined }),
    ...(generic === undefined ? {} : { generic }),
  });
};

const isIsoDateTimeWithOffset = (value: string): boolean =>
  ISO_DATE_TIME_WITH_OFFSET.test(value) && !Number.isNaN(Date.parse(value));

const validateCouple = (value: unknown, path: string): Result<{ names: [string, string] }> => {
  if (value === undefined) {
    return err([failure(path, "missing", 'Missing "couple".')]);
  }
  if (!isRecord(value)) {
    return err([failure(path, "expected_mapping", "Expected a couple object.")]);
  }

  const errors = unknownKeys(value, ["names"], path);
  const names = value.names;

  if (names === undefined) {
    errors.push(failure(`${path}.names`, "missing", 'Missing "names".'));
    return err(errors);
  }
  if (!Array.isArray(names)) {
    errors.push(failure(`${path}.names`, "unexpected_type", '"names" must be an array.'));
    return err(errors);
  }
  if (names.length !== 2) {
    errors.push(failure(`${path}.names`, "invalid_length", "Exactly two names are required."));
  }

  const [first, second] = names;
  if (!isNonEmptyString(first)) {
    errors.push(
      failure(`${path}.names[0]`, "empty_string", "The first name must be a non-empty string."),
    );
  }
  if (!isNonEmptyString(second)) {
    errors.push(
      failure(`${path}.names[1]`, "empty_string", "The second name must be a non-empty string."),
    );
  }

  if (errors.length > 0) {
    return err(errors);
  }
  return ok({ names: [first as string, second as string] });
};

const validateCountdownLabels = (value: unknown, path: string): Result<CountdownLabels> => {
  if (value === undefined) {
    return err([failure(path, "missing", 'Missing "labels".')]);
  }
  if (!isRecord(value)) {
    return err([failure(path, "expected_mapping", "Expected a labels object.")]);
  }

  const errors = unknownKeys(value, ["days", "hours", "minutes"], path);
  const days = readString(value, "days", path, errors);
  const hours = readString(value, "hours", path, errors);
  const minutes = readString(value, "minutes", path, errors);

  if (errors.length > 0 || days === undefined || hours === undefined || minutes === undefined) {
    return err(errors);
  }
  return ok({ days, hours, minutes });
};

const validateCountdown = (value: unknown, path: string): Result<CountdownContent> => {
  if (!isRecord(value)) {
    return err([failure(path, "expected_mapping", "Expected a countdown object.")]);
  }

  const errors = unknownKeys(value, ["labels", "completed"], path);
  const completed = readString(value, "completed", path, errors);
  const labels = validateCountdownLabels(value.labels, `${path}.labels`);
  if (!labels.ok) {
    errors.push(...labels.errors);
  }

  if (errors.length > 0 || completed === undefined || !labels.ok) {
    return err(errors);
  }
  return ok({ labels: labels.value, completed });
};

const validateEvent = (
  value: unknown,
  path: string,
): Result<{ date: string; countdown?: CountdownContent }> => {
  if (value === undefined) {
    return err([failure(path, "missing", 'Missing "event".')]);
  }
  if (!isRecord(value)) {
    return err([failure(path, "expected_mapping", "Expected an event object.")]);
  }

  const errors = unknownKeys(value, ["date", "countdown"], path);
  const date = readString(value, "date", path, errors);
  const countdown =
    value.countdown === undefined
      ? undefined
      : validateCountdown(value.countdown, `${path}.countdown`);
  if (countdown !== undefined && !countdown.ok) {
    errors.push(...countdown.errors);
  }

  if (date !== undefined && !isIsoDateTimeWithOffset(date)) {
    errors.push(
      failure(
        `${path}.date`,
        "invalid_date",
        '"date" must be an ISO 8601 date-time with an explicit offset.',
      ),
    );
  }

  if (errors.length > 0 || date === undefined || (countdown !== undefined && !countdown.ok)) {
    return err(errors);
  }
  return ok({
    date,
    ...(countdown === undefined ? {} : { countdown: countdown.value }),
  });
};

const validateGenericSection = (value: RecordValue, path: string): Result<ContentSection> => {
  const errors = unknownKeys(value, ["id", "title", "blocks"], path);
  const id = readString(value, "id", path, errors);
  const title = value.title === undefined ? undefined : readString(value, "title", path, errors);
  const blocks = validateBlocks(value.blocks, `${path}.blocks`);

  if (!blocks.ok) {
    errors.push(...blocks.errors);
  }

  if (errors.length > 0 || id === undefined || !blocks.ok) {
    return err(errors);
  }
  return ok({
    id,
    ...(title === undefined ? {} : { title }),
    blocks: blocks.value,
  });
};

const validateRsvpSection = (value: RecordValue, path: string): Result<RsvpSection> => {
  const errors = unknownKeys(
    value,
    ["id", "type", "title", "tallyUrl", "nameFieldId", "attendance", "messages", "blocks"],
    path,
  );
  const id = readString(value, "id", path, errors);
  const title = value.title === undefined ? undefined : readString(value, "title", path, errors);
  const tallyUrl = readOptionalString(value, "tallyUrl", path, errors);
  const nameFieldId = readOptionalString(value, "nameFieldId", path, errors);
  const attendance =
    value.attendance === undefined
      ? undefined
      : validateAttendance(value.attendance, `${path}.attendance`);
  const messages =
    value.messages === undefined ? undefined : validateMessages(value.messages, `${path}.messages`);
  const hasTallyUrl = value.tallyUrl !== undefined;
  const hasNameFieldId = value.nameFieldId !== undefined;

  if (attendance !== undefined && !attendance.ok) {
    errors.push(...attendance.errors);
  }
  if (messages !== undefined && !messages.ok) {
    errors.push(...messages.errors);
  }
  if (value.attendance !== undefined && !hasTallyUrl) {
    errors.push(
      failure(
        `${path}.attendance`,
        "rsvp_pair",
        '"attendance" requires "tallyUrl" and "nameFieldId".',
      ),
    );
  }

  if (hasTallyUrl !== hasNameFieldId) {
    errors.push(
      failure(
        hasTallyUrl ? `${path}.nameFieldId` : `${path}.tallyUrl`,
        "rsvp_pair",
        '"tallyUrl" and "nameFieldId" must be provided together or both omitted.',
      ),
    );
  }
  if (tallyUrl !== undefined && !isTallyUrl(tallyUrl)) {
    errors.push(
      failure(
        `${path}.tallyUrl`,
        "invalid_url",
        '"tallyUrl" must be an https://tally.so/embed/<id> URL.',
      ),
    );
  }
  if ("blocks" in value) {
    errors.push(
      failure(`${path}.blocks`, "rsvp_blocks", "The RSVP section cannot contain blocks."),
    );
  }

  if (errors.length > 0 || id === undefined) {
    return err(errors);
  }
  return ok({
    id,
    type: "rsvp",
    ...(title === undefined ? {} : { title }),
    ...(tallyUrl === undefined ? {} : { tallyUrl }),
    ...(nameFieldId === undefined ? {} : { nameFieldId }),
    ...(attendance === undefined || !attendance.ok ? {} : { attendance: attendance.value }),
    ...(messages === undefined || !messages.ok ? {} : { messages: messages.value }),
  });
};

const validateSection = (value: unknown, path: string): Result<Section> => {
  if (!isRecord(value)) {
    return err([failure(path, "expected_mapping", "Expected a section object.")]);
  }

  const type = value.type;
  if (type === undefined) {
    return validateGenericSection(value, path);
  }
  if (type === "rsvp") {
    return validateRsvpSection(value, path);
  }
  return err([failure(`${path}.type`, "invalid_section_type", "Unknown section type.")]);
};

const validateSections = (value: unknown, path: string): Result<Section[]> => {
  if (value === undefined) {
    return err([failure(path, "missing", 'Missing "sections".')]);
  }
  if (!Array.isArray(value)) {
    return err([failure(path, "unexpected_type", 'Expected an array in "sections".')]);
  }
  if (value.length === 0) {
    return err([failure(path, "empty_array", '"sections" must not be empty.')]);
  }

  const errors: ContentError[] = [];
  const sections: Section[] = [];
  const ids = new Set<string>();
  let rsvpCount = 0;

  value.forEach((entry, index) => {
    const sectionPath = `${path}[${index}]`;
    if (isRecord(entry) && entry.type === "rsvp") {
      rsvpCount += 1;
    }

    const result = validateSection(entry, sectionPath);
    if (!result.ok) {
      errors.push(...result.errors);
      return;
    }

    if (ids.has(result.value.id)) {
      errors.push(
        failure(`${sectionPath}.id`, "duplicate_id", `Duplicate section id "${result.value.id}".`),
      );
    } else {
      ids.add(result.value.id);
    }
    sections.push(result.value);
  });

  if (rsvpCount === 0) {
    errors.push(failure(path, "rsvp_missing", "Exactly one RSVP section is required."));
  }
  if (rsvpCount > 1) {
    errors.push(failure(path, "rsvp_multiple", "Exactly one RSVP section is required."));
  }

  if (errors.length > 0) {
    return err(errors);
  }
  return ok(sections);
};

export function validateContent(value: unknown): Result<Content> {
  if (!isRecord(value)) {
    return err([failure("$", "expected_mapping", "Expected a content object.")]);
  }

  const errors = unknownKeys(value, TOP_LEVEL_KEYS, "$");
  const version = value.version;
  const sectionNumbers = value.sectionNumbers;

  if (version === undefined) {
    errors.push(failure("$.version", "missing", 'Missing "version".'));
  } else if (version !== 1) {
    errors.push(failure("$.version", "unexpected_type", '"version" must be 1.'));
  }

  if (sectionNumbers !== undefined && typeof sectionNumbers !== "boolean") {
    errors.push(
      failure("$.sectionNumbers", "unexpected_type", '"sectionNumbers" must be a boolean.'),
    );
  }

  const couple = validateCouple(value.couple, "$.couple");
  if (!couple.ok) {
    errors.push(...couple.errors);
  }

  const event = validateEvent(value.event, "$.event");
  if (!event.ok) {
    errors.push(...event.errors);
  }

  const sections = validateSections(value.sections, "$.sections");
  if (!sections.ok) {
    errors.push(...sections.errors);
  }

  if (errors.length > 0 || !couple.ok || !event.ok || !sections.ok) {
    return err(errors);
  }
  return ok({
    version: 1,
    ...(typeof sectionNumbers === "boolean" ? { sectionNumbers } : {}),
    couple: couple.value,
    event: event.value,
    sections: sections.value,
  });
}
