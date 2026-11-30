import { type SecureResult, secureErr, secureFailure, secureOk } from "./errors";
import { decodeBase64Url } from "./format";

const KEY_BYTES = 32;

export type SecureKey = {
  hmacKey: CryptoKey;
  aesKey: CryptoKey;
};

export async function parseKey(value: string | null | undefined): Promise<SecureResult<SecureKey>> {
  const encoded = value?.trim();
  if (!encoded) {
    return secureErr([secureFailure("$", "invalid_key", "A key is required.")]);
  }

  const bytes = decodeBase64Url(encoded);
  if (!bytes || bytes.length !== KEY_BYTES) {
    return secureErr([
      secureFailure("$", "invalid_key", "The key must be 32 bytes encoded as base64url."),
    ]);
  }

  try {
    const [hmacKey, aesKey] = await Promise.all([
      crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, ["verify"]),
      crypto.subtle.importKey("raw", bytes, { name: "AES-GCM" }, false, ["decrypt"]),
    ]);

    return secureOk({ hmacKey, aesKey });
  } catch {
    return secureErr([secureFailure("$", "invalid_key", "The key could not be imported.")]);
  }
}
