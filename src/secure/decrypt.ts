import { type SecureResult, secureErr, secureFailure, secureOk } from "./errors";
import { decodeBase64Url, parseEncryptedEnvelope, textDecoder } from "./format";
import type { SecureKey } from "./key";

const IV_BYTES = 12;

export async function decryptContent(
  key: SecureKey,
  value: unknown,
): Promise<SecureResult<string>> {
  const parsed = parseEncryptedEnvelope(value);
  if (!parsed.ok) {
    return secureErr(parsed.errors);
  }

  const iv = decodeBase64Url(parsed.value.iv);
  if (!iv || iv.length !== IV_BYTES) {
    return secureErr([secureFailure("$.iv", "invalid_iv", "The IV must be 12 bytes.")]);
  }

  const ciphertext = decodeBase64Url(parsed.value.ciphertext);
  if (!ciphertext || ciphertext.length === 0) {
    return secureErr([
      secureFailure("$.ciphertext", "invalid_ciphertext", "The ciphertext is invalid."),
    ]);
  }

  let plaintext: ArrayBuffer;
  try {
    plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key.aesKey, ciphertext);
  } catch {
    return secureErr([
      secureFailure("$", "decryption_failed", "The content could not be decrypted."),
    ]);
  }

  try {
    return secureOk(textDecoder.decode(plaintext));
  } catch {
    return secureErr([
      secureFailure("$", "invalid_plaintext", "The decrypted content is not valid UTF-8."),
    ]);
  }
}
