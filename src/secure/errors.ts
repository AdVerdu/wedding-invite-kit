export type SecureErrorCode =
  | "invalid_key"
  | "invalid_verifier"
  | "verification_failed"
  | "invalid_envelope"
  | "invalid_iv"
  | "invalid_ciphertext"
  | "decryption_failed"
  | "invalid_plaintext";

export type SecureError = {
  path: string;
  code: SecureErrorCode;
  message: string;
};

export type SecureResult<T> = { ok: true; value: T } | { ok: false; errors: SecureError[] };

export function secureOk<T>(value: T): SecureResult<T> {
  return { ok: true, value };
}

export function secureErr<T>(errors: SecureError[]): SecureResult<T> {
  return { ok: false, errors };
}

export function secureFailure(path: string, code: SecureErrorCode, message: string): SecureError {
  return { path, code, message };
}
