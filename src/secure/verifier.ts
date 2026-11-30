import { type SecureResult, secureErr, secureFailure, secureOk } from "./errors";
import { decodeBase64Url, parseVerifierEnvelope, textEncoder, VERIFIER_MESSAGE } from "./format";
import type { SecureKey } from "./key";

const HMAC_BYTES = 32;

export async function verifyVerifier(key: SecureKey, value: unknown): Promise<SecureResult<true>> {
  const parsed = parseVerifierEnvelope(value);
  if (!parsed.ok) {
    return secureErr(parsed.errors);
  }

  const signature = decodeBase64Url(parsed.value.value);
  if (!signature || signature.length !== HMAC_BYTES) {
    return secureErr([
      secureFailure("$.value", "invalid_verifier", "The verifier signature is invalid."),
    ]);
  }

  try {
    const valid = await crypto.subtle.verify(
      "HMAC",
      key.hmacKey,
      signature,
      textEncoder.encode(VERIFIER_MESSAGE),
    );

    if (!valid) {
      return secureErr([secureFailure("$", "verification_failed", "The key is not valid.")]);
    }

    return secureOk<true>(true);
  } catch {
    return secureErr([secureFailure("$", "verification_failed", "The key could not be verified.")]);
  }
}
