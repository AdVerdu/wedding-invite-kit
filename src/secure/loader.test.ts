// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { decodeBase64Url, encodeBase64Url, textEncoder, VERIFIER_MESSAGE } from "./format";
import type { SecureKey } from "./key";
import { parseKey } from "./key";
import {
  type FetchLike,
  KEY_STORAGE_KEY,
  type KeyStorage,
  keyFromHash,
  type LoaderLocation,
  type LoaderResult,
  loadSecureContent,
} from "./loader";

type TestKey = {
  encoded: string;
  key: SecureKey;
  hmacSignKey: CryptoKey;
  aesEncryptKey: CryptoKey;
};

const contentYaml = `version: 1
couple:
  names: [Ana, Luis]
event:
  date: "2026-06-20T17:00:00-05:00"
sections:
  - id: welcome
    title: Bienvenida
    blocks:
      - type: text
        text: Hola
  - id: rsvp
    type: rsvp
    title: RSVP
    tallyUrl: https://tally.so/embed/test123
    nameFieldId: name
`;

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

const createLocation = (hash: string, search = "?lang=es"): LoaderLocation => ({
  pathname: "/invite/",
  search,
  hash,
});

const createStorage = (initial: Record<string, string> = {}): KeyStorage => {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
};

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const createFetch = (
  verifier: unknown,
  files: Partial<Record<"es" | "en", unknown>>,
): { calls: string[]; fetchFn: FetchLike } => {
  const calls: string[] = [];
  const fetchFn: FetchLike = async (input) => {
    calls.push(input);
    if (input.endsWith("/verifier.json")) {
      return jsonResponse(verifier);
    }

    const match = input.match(/\/content\.(es|en)\.enc$/);
    if (match) {
      const language = match[1] as "es" | "en";
      const file = files[language];
      if (file !== undefined) {
        return jsonResponse(file);
      }
    }

    return new Response("missing", { status: 404 });
  };
  return { calls, fetchFn };
};

const codes = (result: LoaderResult): string[] =>
  result.ok ? [] : result.errors.map((error) => error.code);

describe("keyFromHash", () => {
  it("reads the k fragment and ignores other fragments", () => {
    expect(keyFromHash("#k=abc")).toBe("abc");
    expect(keyFromHash("#other=1&k=abc")).toBe("abc");
    expect(keyFromHash("#other=1")).toBeNull();
    expect(keyFromHash("")).toBeNull();
  });
});

describe("loadSecureContent", () => {
  it("does not touch the network when the key is missing", async () => {
    const fetchFn = vi.fn<FetchLike>();
    const result = await loadSecureContent({
      location: createLocation(""),
      storage: createStorage(),
      fetch: fetchFn,
      replaceUrl: vi.fn(),
    });

    expect(codes(result)).toContain("unauthorized");
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("does not touch the network when the key is malformed", async () => {
    const fetchFn = vi.fn<FetchLike>();
    const replaceUrl = vi.fn();
    const result = await loadSecureContent({
      location: createLocation("#k=bad"),
      storage: createStorage(),
      fetch: fetchFn,
      replaceUrl,
    });

    expect(codes(result)).toContain("unauthorized");
    expect(fetchFn).not.toHaveBeenCalled();
    expect(replaceUrl).toHaveBeenCalledWith("/invite/?lang=es");
  });

  it("fetches only the verifier when the key is wrong", async () => {
    const key = await createKey();
    const otherKey = await createKey();
    const verifier = await createVerifier(otherKey);
    const encrypted = await createEncrypted(key, contentYaml);
    const { calls, fetchFn } = createFetch(verifier, { es: encrypted });

    const result = await loadSecureContent({
      location: createLocation(`#k=${key.encoded}`),
      storage: createStorage(),
      fetch: fetchFn,
      replaceUrl: vi.fn(),
    });

    expect(codes(result)).toContain("unauthorized");
    expect(calls).toEqual(["/generated/verifier.json"]);
  });

  it("loads and validates the selected language", async () => {
    const key = await createKey();
    const verifier = await createVerifier(key);
    const encrypted = await createEncrypted(key, contentYaml);
    const { calls, fetchFn } = createFetch(verifier, { es: encrypted, en: encrypted });
    const storage = createStorage();
    const replaceUrl = vi.fn();

    const result = await loadSecureContent({
      language: "en",
      location: createLocation(`#k=${key.encoded}`, "?lang=en"),
      storage,
      fetch: fetchFn,
      replaceUrl,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.language).toBe("en");
      expect(result.value.content.couple.names).toEqual(["Ana", "Luis"]);
    }
    expect(calls).toEqual(["/generated/verifier.json", "/generated/content.en.enc"]);
    expect(storage.getItem(KEY_STORAGE_KEY)).toBe(key.encoded);
    expect(replaceUrl).toHaveBeenCalledWith("/invite/?lang=en");
  });

  it("falls back to Spanish for an unknown language", async () => {
    const key = await createKey();
    const verifier = await createVerifier(key);
    const encrypted = await createEncrypted(key, contentYaml);
    const { calls, fetchFn } = createFetch(verifier, { es: encrypted, en: encrypted });

    const result = await loadSecureContent({
      language: "fr",
      location: createLocation(`#k=${key.encoded}`),
      storage: createStorage(),
      fetch: fetchFn,
      replaceUrl: vi.fn(),
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.language).toBe("es");
    }
    expect(calls).toEqual(["/generated/verifier.json", "/generated/content.es.enc"]);
  });

  it("reuses the stored key when the fragment is gone", async () => {
    const key = await createKey();
    const verifier = await createVerifier(key);
    const encrypted = await createEncrypted(key, contentYaml);
    const { calls, fetchFn } = createFetch(verifier, { es: encrypted });
    const replaceUrl = vi.fn();

    const result = await loadSecureContent({
      location: createLocation(""),
      storage: createStorage({ [KEY_STORAGE_KEY]: key.encoded }),
      fetch: fetchFn,
      replaceUrl,
    });

    expect(result.ok).toBe(true);
    expect(calls).toEqual(["/generated/verifier.json", "/generated/content.es.enc"]);
    expect(replaceUrl).not.toHaveBeenCalled();
  });

  it("returns unavailable when the verifier cannot be fetched", async () => {
    const calls: string[] = [];
    const fetchFn: FetchLike = async (input) => {
      calls.push(input);
      return new Response("failed", { status: 500 });
    };
    const key = await createKey();

    const result = await loadSecureContent({
      location: createLocation(`#k=${key.encoded}`),
      storage: createStorage(),
      fetch: fetchFn,
      replaceUrl: vi.fn(),
    });

    expect(codes(result)).toContain("content_unavailable");
    expect(calls).toEqual(["/generated/verifier.json"]);
  });

  it("returns unavailable when the content file is missing", async () => {
    const key = await createKey();
    const verifier = await createVerifier(key);
    const { calls, fetchFn } = createFetch(verifier, {});

    const result = await loadSecureContent({
      location: createLocation(`#k=${key.encoded}`),
      storage: createStorage(),
      fetch: fetchFn,
      replaceUrl: vi.fn(),
    });

    expect(codes(result)).toContain("content_unavailable");
    expect(calls).toEqual(["/generated/verifier.json", "/generated/content.es.enc"]);
  });

  it("rejects tampered content", async () => {
    const key = await createKey();
    const verifier = await createVerifier(key);
    const encrypted = (await createEncrypted(key, contentYaml)) as {
      ciphertext: string;
    };
    const bytes = decodeBase64Url(encrypted.ciphertext);
    if (!bytes) {
      throw new Error("Test ciphertext did not decode.");
    }
    bytes[0] = (bytes[0] ?? 0) ^ 1;
    const { fetchFn } = createFetch(verifier, {
      es: { ...encrypted, ciphertext: encodeBase64Url(bytes) },
    });

    const result = await loadSecureContent({
      location: createLocation(`#k=${key.encoded}`),
      storage: createStorage(),
      fetch: fetchFn,
      replaceUrl: vi.fn(),
    });

    expect(codes(result)).toContain("content_unavailable");
  });

  it("rejects invalid content after decryption", async () => {
    const key = await createKey();
    const verifier = await createVerifier(key);
    const encrypted = await createEncrypted(key, "hello");
    const { fetchFn } = createFetch(verifier, { es: encrypted });

    const result = await loadSecureContent({
      location: createLocation(`#k=${key.encoded}`),
      storage: createStorage(),
      fetch: fetchFn,
      replaceUrl: vi.fn(),
    });

    expect(codes(result)).toContain("invalid_content");
  });
});
