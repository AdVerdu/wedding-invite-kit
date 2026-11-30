// @vitest-environment node
import { describe, expect, it } from "vitest";
import { decryptContent } from "./decrypt";
import {
  decodeBase64Url,
  encodeBase64Url,
  parseEncryptedEnvelope,
  parseVerifierEnvelope,
  textEncoder,
  VERIFIER_MESSAGE,
} from "./format";
import { parseKey, type SecureKey } from "./key";
import { verifyVerifier } from "./verifier";

type TestKey = {
  encoded: string;
  key: SecureKey;
  hmacSignKey: CryptoKey;
  aesEncryptKey: CryptoKey;
};

const randomBytes = (length: number): Uint8Array<ArrayBuffer> =>
  crypto.getRandomValues(new Uint8Array(length));

const createKey = async (): Promise<TestKey> => {
  const raw = randomBytes(32);
  const encoded = encodeBase64Url(raw);
  const parsed = await parseKey(encoded);
  if (!parsed.ok) {
    throw new Error("Test key did not parse.");
  }

  const [hmacSignKey, aesEncryptKey] = await Promise.all([
    crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]),
    crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt"]),
  ]);

  return { encoded, key: parsed.value, hmacSignKey, aesEncryptKey };
};

const createVerifier = async (key: TestKey): Promise<unknown> => {
  const signature = await crypto.subtle.sign(
    "HMAC",
    key.hmacSignKey,
    textEncoder.encode(VERIFIER_MESSAGE),
  );
  return {
    version: 1,
    alg: "HMAC-SHA-256",
    value: encodeBase64Url(new Uint8Array(signature)),
  };
};

const createEncrypted = async (key: TestKey, plaintext: string): Promise<unknown> => {
  const iv = randomBytes(12);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key.aesEncryptKey,
    textEncoder.encode(plaintext),
  );
  return {
    version: 1,
    alg: "AES-256-GCM",
    iv: encodeBase64Url(iv),
    ciphertext: encodeBase64Url(new Uint8Array(ciphertext)),
  };
};

const errorCodes = (result: { ok: true } | { ok: false; errors: { code: string }[] }) =>
  result.ok ? [] : result.errors.map((error) => error.code);

describe("secure format", () => {
  it("roundtrips base64url bytes", () => {
    const bytes = new Uint8Array([0, 1, 2, 253, 254, 255]);
    expect(decodeBase64Url(encodeBase64Url(bytes))).toEqual(bytes);
  });

  it("rejects invalid base64url", () => {
    expect(decodeBase64Url("")).toBeNull();
    expect(decodeBase64Url("a")).toBeNull();
    expect(decodeBase64Url("not valid!")).toBeNull();
  });

  it("parses a verifier envelope and rejects unknown keys", () => {
    const envelope = { version: 1, alg: "HMAC-SHA-256", value: "abc" };
    expect(parseVerifierEnvelope(envelope)).toEqual({ ok: true, value: envelope });
    expect(parseVerifierEnvelope({ ...envelope, extra: true }).ok).toBe(false);
  });

  it("parses an encrypted envelope and rejects unknown keys", () => {
    const envelope = { version: 1, alg: "AES-256-GCM", iv: "abc", ciphertext: "def" };
    expect(parseEncryptedEnvelope(envelope)).toEqual({ ok: true, value: envelope });
    expect(parseEncryptedEnvelope({ ...envelope, extra: true }).ok).toBe(false);
  });
});

describe("secure key", () => {
  it("parses a 32-byte base64url key", async () => {
    const key = await createKey();
    expect((await parseKey(key.encoded)).ok).toBe(true);
    expect((await parseKey(` ${key.encoded} `)).ok).toBe(true);
  });

  it("rejects missing and malformed keys", async () => {
    expect(errorCodes(await parseKey(undefined))).toContain("invalid_key");
    expect(errorCodes(await parseKey(""))).toContain("invalid_key");
    expect(errorCodes(await parseKey("not-a-key"))).toContain("invalid_key");
    expect(errorCodes(await parseKey(encodeBase64Url(randomBytes(31))))).toContain("invalid_key");
    expect(errorCodes(await parseKey(encodeBase64Url(randomBytes(33))))).toContain("invalid_key");
  });

  it("does not leak the key in errors", async () => {
    const encoded = encodeBase64Url(randomBytes(31));
    const result = await parseKey(encoded);
    expect(JSON.stringify(result)).not.toContain(encoded);
  });
});

describe("secure verifier", () => {
  it("accepts a matching verifier", async () => {
    const key = await createKey();
    expect((await verifyVerifier(key.key, await createVerifier(key))).ok).toBe(true);
  });

  it("rejects a verifier for another key", async () => {
    const key = await createKey();
    const otherKey = await createKey();
    const result = await verifyVerifier(key.key, await createVerifier(otherKey));
    expect(errorCodes(result)).toContain("verification_failed");
  });

  it("rejects malformed verifiers without leaking values", async () => {
    const key = await createKey();
    const result = await verifyVerifier(key.key, {
      version: 1,
      alg: "HMAC-SHA-256",
      value: "secret",
    });
    expect(errorCodes(result)).toContain("invalid_verifier");
    expect(JSON.stringify(result)).not.toContain("secret");
  });
});

describe("secure decrypt", () => {
  it("decrypts content with the matching key", async () => {
    const key = await createKey();
    const plaintext = "version: 1\ncouple:\n  names: [Ana, Luis]\n";
    expect(await decryptContent(key.key, await createEncrypted(key, plaintext))).toEqual({
      ok: true,
      value: plaintext,
    });
  });

  it("rejects a different key", async () => {
    const key = await createKey();
    const otherKey = await createKey();
    const envelope = await createEncrypted(otherKey, "private-value");
    expect(errorCodes(await decryptContent(key.key, envelope))).toContain("decryption_failed");
  });

  it("rejects tampered ciphertext", async () => {
    const key = await createKey();
    const envelope = (await createEncrypted(key, "private-value")) as {
      ciphertext: string;
    };
    const bytes = decodeBase64Url(envelope.ciphertext);
    if (!bytes) {
      throw new Error("Test ciphertext did not decode.");
    }
    bytes[0] = (bytes[0] ?? 0) ^ 1;
    const tampered = { ...envelope, ciphertext: encodeBase64Url(bytes) };
    expect(errorCodes(await decryptContent(key.key, tampered))).toContain("decryption_failed");
  });

  it("rejects malformed envelopes and IVs", async () => {
    const key = await createKey();
    const envelope = await createEncrypted(key, "private-value");
    expect(errorCodes(await decryptContent(key.key, null))).toContain("invalid_envelope");
    expect(
      errorCodes(await decryptContent(key.key, { ...(envelope as object), iv: "short" })),
    ).toContain("invalid_iv");
  });

  it("does not leak plaintext on failure", async () => {
    const key = await createKey();
    const otherKey = await createKey();
    const result = await decryptContent(key.key, await createEncrypted(otherKey, "private-value"));
    expect(JSON.stringify(result)).not.toContain("private-value");
  });
});
