import {
  type EncryptedEnvelope,
  encodeBase64Url,
  textEncoder,
  VERIFIER_MESSAGE,
  type VerifierEnvelope,
} from "../src/secure/format";

export const KEY_BYTES = 32;
const IV_BYTES = 12;

export function generateKey(): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(KEY_BYTES));
}

const importKey = async (raw: Uint8Array<ArrayBuffer>, usage: "sign" | "encrypt") => {
  if (usage === "sign") {
    return crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  }
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt"]);
};

export async function createVerifierEnvelope(
  raw: Uint8Array<ArrayBuffer>,
): Promise<VerifierEnvelope> {
  const key = await importKey(raw, "sign");
  const signature = await crypto.subtle.sign("HMAC", key, textEncoder.encode(VERIFIER_MESSAGE));
  return {
    version: 1,
    alg: "HMAC-SHA-256",
    value: encodeBase64Url(new Uint8Array(signature)),
  };
}

export async function encryptContent(
  raw: Uint8Array<ArrayBuffer>,
  plaintext: string,
): Promise<EncryptedEnvelope> {
  const key = await importKey(raw, "encrypt");
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    textEncoder.encode(plaintext),
  );
  return {
    version: 1,
    alg: "AES-256-GCM",
    iv: encodeBase64Url(iv),
    ciphertext: encodeBase64Url(new Uint8Array(ciphertext)),
  };
}
