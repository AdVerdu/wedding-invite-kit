import { type SecureError, type SecureResult, secureErr, secureFailure, secureOk } from "./errors";

export const VERIFIER_MESSAGE = "wedding-invite:v1:verifier";
export const textEncoder = new TextEncoder();
export const textDecoder = new TextDecoder("utf-8", { fatal: true });

export type VerifierEnvelope = {
  version: 1;
  alg: "HMAC-SHA-256";
  value: string;
};

export type EncryptedEnvelope = {
  version: 1;
  alg: "AES-256-GCM";
  iv: string;
  ciphertext: string;
};

type RecordValue = Record<string, unknown>;

const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
const CHUNK_SIZE = 0x8000;

const isRecord = (value: unknown): value is RecordValue =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;

const unknownKeys = (
  value: RecordValue,
  allowed: readonly string[],
  path: string,
  code: SecureError["code"],
): SecureError[] => {
  const allowedKeys = new Set(allowed);
  return Object.keys(value)
    .filter((key) => !allowedKeys.has(key))
    .map((key) => secureFailure(`${path}.${key}`, code, `Unknown key "${key}".`));
};

export function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += CHUNK_SIZE) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + CHUNK_SIZE));
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> | null {
  if (!value || !BASE64URL_PATTERN.test(value)) {
    return null;
  }

  const remainder = value.length % 4;
  if (remainder === 1) {
    return null;
  }

  const padding = remainder === 0 ? 0 : 4 - remainder;
  const padded = value.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat(padding);

  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return null;
  }
}

export function parseVerifierEnvelope(value: unknown): SecureResult<VerifierEnvelope> {
  if (!isRecord(value)) {
    return secureErr([
      secureFailure("$", "invalid_verifier", "The verifier must be a JSON object."),
    ]);
  }

  const errors = unknownKeys(value, ["version", "alg", "value"], "$", "invalid_verifier");
  const version = value.version;
  const alg = value.alg;
  const verifierValue = value.value;

  if (version !== 1) {
    errors.push(secureFailure("$.version", "invalid_verifier", '"version" must be 1.'));
  }
  if (alg !== "HMAC-SHA-256") {
    errors.push(secureFailure("$.alg", "invalid_verifier", '"alg" must be "HMAC-SHA-256".'));
  }
  if (!isNonEmptyString(verifierValue)) {
    errors.push(
      secureFailure("$.value", "invalid_verifier", '"value" must be a non-empty string.'),
    );
  }

  if (errors.length > 0) {
    return secureErr(errors);
  }

  return secureOk({
    version: 1,
    alg: "HMAC-SHA-256",
    value: verifierValue as string,
  });
}

export function parseEncryptedEnvelope(value: unknown): SecureResult<EncryptedEnvelope> {
  if (!isRecord(value)) {
    return secureErr([
      secureFailure("$", "invalid_envelope", "Encrypted content must be a JSON object."),
    ]);
  }

  const errors = unknownKeys(
    value,
    ["version", "alg", "iv", "ciphertext"],
    "$",
    "invalid_envelope",
  );
  const version = value.version;
  const alg = value.alg;
  const iv = value.iv;
  const ciphertext = value.ciphertext;

  if (version !== 1) {
    errors.push(secureFailure("$.version", "invalid_envelope", '"version" must be 1.'));
  }
  if (alg !== "AES-256-GCM") {
    errors.push(secureFailure("$.alg", "invalid_envelope", '"alg" must be "AES-256-GCM".'));
  }
  if (!isNonEmptyString(iv)) {
    errors.push(secureFailure("$.iv", "invalid_envelope", '"iv" must be a non-empty string.'));
  }
  if (!isNonEmptyString(ciphertext)) {
    errors.push(
      secureFailure("$.ciphertext", "invalid_envelope", '"ciphertext" must be a non-empty string.'),
    );
  }

  if (errors.length > 0) {
    return secureErr(errors);
  }

  return secureOk({
    version: 1,
    alg: "AES-256-GCM",
    iv: iv as string,
    ciphertext: ciphertext as string,
  });
}
