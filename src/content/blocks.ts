import { type ContentError, err, ok, type Result } from "./errors";
import type {
  ContentBlock,
  FaqItem,
  LinkItem,
  ListItem,
  ParagraphsBlock,
  TextBlock,
} from "./types";
import { isSafeHref } from "./url";

type RecordValue = Record<string, unknown>;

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

const readArray = (
  value: RecordValue,
  key: string,
  path: string,
  errors: ContentError[],
): unknown[] | undefined => {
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
  return field;
};

const readHref = (
  value: RecordValue,
  key: string,
  path: string,
  errors: ContentError[],
  required: boolean,
): string | undefined => {
  const field = value[key];
  if (field === undefined) {
    if (required) {
      errors.push(failure(`${path}.${key}`, "missing", `Missing "${key}".`));
    }
    return undefined;
  }
  if (!isNonEmptyString(field)) {
    errors.push(failure(`${path}.${key}`, "empty_string", `"${key}" must be a non-empty string.`));
    return undefined;
  }
  if (!isSafeHref(field)) {
    errors.push(failure(`${path}.${key}`, "invalid_url", `"${key}" must use https: or mailto:.`));
    return undefined;
  }
  return field;
};

const validateText = (value: RecordValue, path: string): Result<TextBlock> => {
  const errors = unknownKeys(value, ["type", "text"], path);
  const text = readString(value, "text", path, errors);

  if (errors.length > 0 || text === undefined) {
    return err(errors);
  }
  return ok({ type: "text", text });
};

const validateParagraphs = (value: RecordValue, path: string): Result<ParagraphsBlock> => {
  const errors = unknownKeys(value, ["type", "paragraphs"], path);
  const paragraphs = readArray(value, "paragraphs", path, errors);
  const values: string[] = [];

  paragraphs?.forEach((paragraph, index) => {
    if (!isNonEmptyString(paragraph)) {
      errors.push(
        failure(
          `${path}.paragraphs[${index}]`,
          "empty_string",
          "Paragraph must be a non-empty string.",
        ),
      );
      return;
    }
    values.push(paragraph);
  });

  if (errors.length > 0) {
    return err(errors);
  }
  return ok({ type: "paragraphs", paragraphs: values });
};

const validateList = (value: RecordValue, path: string): Result<BlockItem> => {
  const errors = unknownKeys(value, ["type", "items"], path);
  const items = readArray(value, "items", path, errors);
  const values: ListItem[] = [];

  items?.forEach((item, index) => {
    const itemPath = `${path}.items[${index}]`;
    if (!isRecord(item)) {
      errors.push(failure(itemPath, "expected_mapping", "Expected a list item object."));
      return;
    }

    const itemErrors = unknownKeys(item, ["label", "value", "href"], itemPath);
    const label = readString(item, "label", itemPath, itemErrors);
    const itemValue =
      item.value === undefined ? undefined : readString(item, "value", itemPath, itemErrors);
    const href = readHref(item, "href", itemPath, itemErrors, false);

    if (itemErrors.length > 0 || label === undefined) {
      errors.push(...itemErrors);
      return;
    }

    values.push({
      label,
      ...(itemValue === undefined ? {} : { value: itemValue }),
      ...(href === undefined ? {} : { href }),
    });
  });

  if (errors.length > 0) {
    return err(errors);
  }
  return ok({ type: "list", items: values });
};

const validateLinks = (value: RecordValue, path: string): Result<BlockItem> => {
  const errors = unknownKeys(value, ["type", "items"], path);
  const items = readArray(value, "items", path, errors);
  const values: LinkItem[] = [];

  items?.forEach((item, index) => {
    const itemPath = `${path}.items[${index}]`;
    if (!isRecord(item)) {
      errors.push(failure(itemPath, "expected_mapping", "Expected a link item object."));
      return;
    }

    const itemErrors = unknownKeys(item, ["label", "href"], itemPath);
    const label = readString(item, "label", itemPath, itemErrors);
    const href = readHref(item, "href", itemPath, itemErrors, true);

    if (itemErrors.length > 0 || label === undefined || href === undefined) {
      errors.push(...itemErrors);
      return;
    }

    values.push({ label, href });
  });

  if (errors.length > 0) {
    return err(errors);
  }
  return ok({ type: "links", items: values });
};

const validateFaq = (value: RecordValue, path: string): Result<BlockItem> => {
  const errors = unknownKeys(value, ["type", "items"], path);
  const items = readArray(value, "items", path, errors);
  const values: FaqItem[] = [];

  items?.forEach((item, index) => {
    const itemPath = `${path}.items[${index}]`;
    if (!isRecord(item)) {
      errors.push(failure(itemPath, "expected_mapping", "Expected a FAQ item object."));
      return;
    }

    const itemErrors = unknownKeys(item, ["question", "answer"], itemPath);
    const question = readString(item, "question", itemPath, itemErrors);
    const answer = readString(item, "answer", itemPath, itemErrors);

    if (itemErrors.length > 0 || question === undefined || answer === undefined) {
      errors.push(...itemErrors);
      return;
    }

    values.push({ question, answer });
  });

  if (errors.length > 0) {
    return err(errors);
  }
  return ok({ type: "faq", items: values });
};

type BlockItem =
  | { type: "list"; items: ListItem[] }
  | { type: "links"; items: LinkItem[] }
  | { type: "faq"; items: FaqItem[] };

const validateBlock = (value: unknown, path: string): Result<ContentBlock> => {
  if (!isRecord(value)) {
    return err([failure(path, "expected_mapping", "Expected a block object.")]);
  }

  const type = value.type;
  if (type === undefined) {
    return err([failure(`${path}.type`, "missing", 'Missing "type".')]);
  }
  if (typeof type !== "string") {
    return err([failure(`${path}.type`, "unexpected_type", '"type" must be a string.')]);
  }

  switch (type) {
    case "text":
      return validateText(value, path);
    case "paragraphs":
      return validateParagraphs(value, path);
    case "list":
      return validateList(value, path);
    case "links":
      return validateLinks(value, path);
    case "faq":
      return validateFaq(value, path);
    default:
      return err([failure(`${path}.type`, "invalid_block_type", "Unknown block type.")]);
  }
};

export function validateBlocks(value: unknown, path: string): Result<ContentBlock[]> {
  if (!Array.isArray(value)) {
    return err([failure(path, "unexpected_type", "Expected an array of blocks.")]);
  }
  if (value.length === 0) {
    return err([failure(path, "empty_array", "Expected at least one block.")]);
  }

  const blocks: ContentBlock[] = [];
  const errors: ContentError[] = [];

  value.forEach((entry, index) => {
    const result = validateBlock(entry, `${path}[${index}]`);
    if (result.ok) {
      blocks.push(result.value);
    } else {
      errors.push(...result.errors);
    }
  });

  return errors.length > 0 ? err(errors) : ok(blocks);
}
