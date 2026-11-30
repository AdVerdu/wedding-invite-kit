export type ContentErrorCode =
  | "yaml_syntax"
  | "expected_mapping"
  | "missing"
  | "unexpected_type"
  | "unknown_key"
  | "empty_string"
  | "empty_array"
  | "invalid_date"
  | "invalid_length"
  | "duplicate_id"
  | "rsvp_missing"
  | "rsvp_multiple"
  | "rsvp_blocks"
  | "rsvp_pair"
  | "invalid_rsvp_attendance"
  | "rsvp_none_configured"
  | "rsvp_id_mismatch"
  | "rsvp_position_mismatch"
  | "invalid_url"
  | "invalid_block_type"
  | "invalid_section_type";

export type ContentError = {
  path: string;
  code: ContentErrorCode;
  message: string;
};

export type Result<T> = { ok: true; value: T } | { ok: false; errors: ContentError[] };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function err<T>(errors: ContentError[]): Result<T> {
  return { ok: false, errors };
}
