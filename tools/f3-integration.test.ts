// @vitest-environment node
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseContentYaml } from "../src/content/parse";
import type { Content } from "../src/content/types";
import { validateContent } from "../src/content/validate";
import { decryptContent } from "../src/secure/decrypt";
import { decodeBase64Url, encodeBase64Url } from "../src/secure/format";
import { parseKey } from "../src/secure/key";
import { type FetchLike, loadSecureContent } from "../src/secure/loader";
import { runContentCrypto } from "./content-crypto";
import { encryptContent } from "./encrypt";

const repoRoot = process.cwd();
const tmpRoot = join(repoRoot, "tmp");
const fixtureEs = join(repoRoot, "src/content/__fixtures__/content.es.yaml");
const fixtureEn = join(repoRoot, "src/content/__fixtures__/content.en.yaml");
let baseDir = "";

beforeAll(async () => {
  await mkdir(tmpRoot, { recursive: true });
  baseDir = await mkdtemp(join(tmpRoot, "f3-integration-"));
});

afterAll(async () => {
  if (baseDir) {
    await rm(baseDir, { recursive: true, force: true });
  }
});

type Workspace = {
  cwd: string;
  key: string;
  calls: string[];
  fetchFn: FetchLike;
};

const expectedContent = async (fixture: string): Promise<Content> => {
  const parsed = parseContentYaml(await readFile(fixture, "utf8"));
  if (!parsed.ok) {
    throw new Error("Fixture did not parse.");
  }
  const validated = validateContent(parsed.value);
  if (!validated.ok) {
    throw new Error("Fixture did not validate.");
  }
  return validated.value;
};

const createFetch = (cwd: string): { calls: string[]; fetchFn: FetchLike } => {
  const calls: string[] = [];
  const fetchFn: FetchLike = async (input) => {
    calls.push(input);
    try {
      const body = await readFile(join(cwd, "public", "generated", basename(input)), "utf8");
      return new Response(body, { status: 200 });
    } catch {
      return new Response("missing", { status: 404 });
    }
  };
  return { calls, fetchFn };
};

const createWorkspace = async (): Promise<Workspace> => {
  const cwd = await mkdtemp(join(baseDir, "case-"));
  await mkdir(join(cwd, "config"), { recursive: true });
  await copyFile(fixtureEs, join(cwd, "config", "content.es.yaml"));
  await copyFile(fixtureEn, join(cwd, "config", "content.en.yaml"));

  const code = await runContentCrypto(["encrypt"], {
    cwd,
    env: { INVITE_BASE_URL: "https://example.test/invite/" },
    stdout: () => undefined,
  });
  if (code !== 0) {
    throw new Error("Encryption failed.");
  }

  const key = (await readFile(join(cwd, "config", "key.txt"), "utf8")).trim();
  const { calls, fetchFn } = createFetch(cwd);
  return { cwd, key, calls, fetchFn };
};

const load = async (workspace: Workspace, language: "es" | "en" | "fr", key = workspace.key) =>
  loadSecureContent({
    language,
    location: { pathname: "/invite/", search: "", hash: `#k=${key}` },
    storage: null,
    fetch: workspace.fetchFn,
    replaceUrl: () => undefined,
  });

describe("F3 integration", () => {
  it("encrypts fixtures and loads both languages through the runtime", async () => {
    const workspace = await createWorkspace();
    const expectedEs = await expectedContent(fixtureEs);
    const expectedEn = await expectedContent(fixtureEn);

    const es = await load(workspace, "es");
    const en = await load(workspace, "en");

    expect(es.ok).toBe(true);
    if (es.ok) {
      expect(es.value.language).toBe("es");
      expect(es.value.content).toEqual(expectedEs);
    }
    expect(en.ok).toBe(true);
    if (en.ok) {
      expect(en.value.language).toBe("en");
      expect(en.value.content).toEqual(expectedEn);
    }
    expect(workspace.calls).toContain("/generated/content.es.enc");
    expect(workspace.calls).toContain("/generated/content.en.enc");
  });

  it("rejects a different key without fetching encrypted content", async () => {
    const workspace = await createWorkspace();
    const wrongKey = encodeBase64Url(crypto.getRandomValues(new Uint8Array(32)));

    const result = await load(workspace, "es", wrongKey);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.map((error) => error.code)).toContain("unauthorized");
    }
    expect(workspace.calls).toEqual(["/generated/verifier.json"]);
  });

  it("rejects tampered encrypted content", async () => {
    const workspace = await createWorkspace();
    const file = join(workspace.cwd, "public", "generated", "content.es.enc");
    const envelope = JSON.parse(await readFile(file, "utf8")) as { ciphertext: string };
    const bytes = decodeBase64Url(envelope.ciphertext);
    if (!bytes) {
      throw new Error("Test ciphertext did not decode.");
    }
    bytes[0] = (bytes[0] ?? 0) ^ 1;
    await writeFile(file, JSON.stringify({ ...envelope, ciphertext: encodeBase64Url(bytes) }));

    const result = await load(workspace, "es");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.map((error) => error.code)).toContain("content_unavailable");
    }
  });

  it("rejects decrypted content that fails F2 validation", async () => {
    const workspace = await createWorkspace();
    const raw = decodeBase64Url(workspace.key);
    if (!raw) {
      throw new Error("Test key did not decode.");
    }
    await writeFile(
      join(workspace.cwd, "public", "generated", "content.es.enc"),
      JSON.stringify(await encryptContent(raw, "hello")),
    );

    const result = await load(workspace, "es");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.map((error) => error.code)).toContain("invalid_content");
    }
  });

  it("keeps plaintext out of generated artifacts", async () => {
    const workspace = await createWorkspace();
    const generated = await readFile(
      join(workspace.cwd, "public", "generated", "content.es.enc"),
      "utf8",
    );
    const key = (await readFile(join(workspace.cwd, "config", "key.txt"), "utf8")).trim();
    const parsed = await parseKey(key);
    if (!parsed.ok) {
      throw new Error("Test key did not import.");
    }
    const envelope = JSON.parse(generated) as unknown;
    const decrypted = await decryptContent(parsed.value, envelope);
    expect(decrypted.ok).toBe(true);
    expect(generated).not.toContain("Ana");
    expect(generated).not.toContain("version: 1");
  });
});
