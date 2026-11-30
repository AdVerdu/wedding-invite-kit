// @vitest-environment node
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decryptContent } from "../src/secure/decrypt";
import { decodeBase64Url, encodeBase64Url } from "../src/secure/format";
import { parseKey } from "../src/secure/key";
import { runContentCrypto } from "./content-crypto";

const repoRoot = process.cwd();
const tmpRoot = join(repoRoot, "tmp");
const fixtureEs = join(repoRoot, "src/content/__fixtures__/content.es.yaml");
const fixtureEn = join(repoRoot, "src/content/__fixtures__/content.en.yaml");

const stripRsvpFields = (source: string): string =>
  source.replace(/^\s+tallyUrl:.*\n/m, "").replace(/^\s+nameFieldId:.*\n/m, "");

const noFormYaml = `version: 1

couple:
  names: ["Ana", "Luis"]

event:
  date: "2027-06-12T17:00:00+02:00"

sections:
  - id: rsvp
    type: rsvp
    title: "RSVP"
`;

let baseDir = "";

beforeAll(async () => {
  await mkdir(tmpRoot, { recursive: true });
  baseDir = await mkdtemp(join(tmpRoot, "f3-cli-"));
});

afterAll(async () => {
  if (baseDir) {
    await rm(baseDir, { recursive: true, force: true });
  }
});

const createWorkspace = async (): Promise<string> => {
  const cwd = await mkdtemp(join(baseDir, "case-"));
  await mkdir(join(cwd, "config"), { recursive: true });
  await writeFile(join(cwd, "config", "content.es.yaml"), await readFile(fixtureEs, "utf8"));
  await writeFile(join(cwd, "config", "content.en.yaml"), await readFile(fixtureEn, "utf8"));
  return cwd;
};

const run = async (
  cwd: string,
  args: string[],
  env: NodeJS.ProcessEnv = {},
): Promise<{ code: number; lines: string[] }> => {
  const lines: string[] = [];
  const code = await runContentCrypto(args, {
    cwd,
    env,
    stdout: (line) => lines.push(line),
  });
  return { code, lines };
};

const readKey = async (cwd: string): Promise<string> =>
  (await readFile(join(cwd, "config", "key.txt"), "utf8")).trim();

const readGenerated = async (cwd: string, file: string): Promise<Record<string, unknown>> =>
  JSON.parse(await readFile(join(cwd, "public", "generated", file), "utf8")) as Record<
    string,
    unknown
  >;

describe("content crypto CLI", () => {
  it("encrypts both languages with one key and a shared verifier", async () => {
    const cwd = await createWorkspace();
    const { code, lines } = await run(cwd, ["encrypt"], {
      INVITE_BASE_URL: "https://example.test/invite/",
    });

    expect(code).toBe(0);
    const key = await readKey(cwd);
    expect(decodeBase64Url(key)?.length).toBe(32);

    const verifier = await readGenerated(cwd, "verifier.json");
    expect(verifier.alg).toBe("HMAC-SHA-256");

    const es = await readGenerated(cwd, "content.es.enc");
    const en = await readGenerated(cwd, "content.en.enc");
    expect(es.alg).toBe("AES-256-GCM");
    expect(en.alg).toBe("AES-256-GCM");
    expect(es.ciphertext).not.toBe(en.ciphertext);
    expect(lines.join("\n")).toContain("https://example.test/invite/#k=");
    expect(JSON.stringify(es)).not.toContain("Ana");
  });

  it("supports CONTENT_DIR for content and key files", async () => {
    const cwd = await createWorkspace();
    await mkdir(join(cwd, "shared"), { recursive: true });
    await writeFile(join(cwd, "shared", "content.es.yaml"), await readFile(fixtureEs, "utf8"));
    await writeFile(join(cwd, "shared", "content.en.yaml"), await readFile(fixtureEn, "utf8"));

    const { code } = await run(cwd, ["encrypt"], { CONTENT_DIR: "shared" });

    expect(code).toBe(0);
    const key = (await readFile(join(cwd, "shared", "key.txt"), "utf8")).trim();
    expect(decodeBase64Url(key)?.length).toBe(32);
    await expect(access(join(cwd, "config", "key.txt"))).rejects.toThrow();
    expect(await readGenerated(cwd, "content.manifest.json")).toMatchObject({
      version: 1,
      languages: ["es", "en"],
    });
  });

  it("writes a non-PII manifest and allows a language without a form", async () => {
    const cwd = await createWorkspace();
    await writeFile(
      join(cwd, "config", "content.en.yaml"),
      stripRsvpFields(await readFile(fixtureEn, "utf8")),
    );

    const { code } = await run(cwd, ["encrypt"]);

    expect(code).toBe(0);
    const manifest = await readGenerated(cwd, "content.manifest.json");
    expect(manifest).toEqual({
      version: 1,
      languages: ["es", "en"],
      rsvp: { es: true, en: false },
    });
    expect(JSON.stringify(manifest)).not.toContain("Ana");
    expect(JSON.stringify(manifest)).not.toContain("tally");
    expect(JSON.stringify(manifest)).not.toContain("field_");
  });

  it("rejects a set with no configured form before writing artifacts", async () => {
    const cwd = await createWorkspace();
    await writeFile(join(cwd, "config", "content.es.yaml"), noFormYaml);
    await writeFile(join(cwd, "config", "content.en.yaml"), noFormYaml);

    const { code, lines } = await run(cwd, ["encrypt"]);

    expect(code).toBe(1);
    expect(lines.join("\n")).toContain("rsvp_none_configured");
    await expect(access(join(cwd, "public", "generated", "content.es.enc"))).rejects.toThrow();
    await expect(
      access(join(cwd, "public", "generated", "content.manifest.json")),
    ).rejects.toThrow();
  });

  it("rejects a cross-language RSVP mismatch before writing artifacts", async () => {
    const cwd = await createWorkspace();
    await writeFile(
      join(cwd, "config", "content.en.yaml"),
      stripRsvpFields(await readFile(fixtureEn, "utf8")).replace("id: rsvp", "id: confirm"),
    );

    const { code, lines } = await run(cwd, ["encrypt"]);

    expect(code).toBe(1);
    expect(lines.join("\n")).toContain("rsvp_id_mismatch");
    await expect(access(join(cwd, "public", "generated", "content.es.enc"))).rejects.toThrow();
  });

  it("reuses the key and verifier on encrypt", async () => {
    const cwd = await createWorkspace();
    expect((await run(cwd, ["encrypt"])).code).toBe(0);
    const firstKey = await readKey(cwd);
    const firstVerifier = await readGenerated(cwd, "verifier.json");
    const firstEs = await readGenerated(cwd, "content.es.enc");

    expect((await run(cwd, ["encrypt"])).code).toBe(0);

    expect(await readKey(cwd)).toBe(firstKey);
    expect(await readGenerated(cwd, "verifier.json")).toEqual(firstVerifier);
    expect((await readGenerated(cwd, "content.es.enc")).ciphertext).not.toBe(firstEs.ciphertext);
  });

  it("decrypts to a file without printing content", async () => {
    const cwd = await createWorkspace();
    expect((await run(cwd, ["encrypt"])).code).toBe(0);

    const { code, lines } = await run(cwd, ["decrypt", "es"]);

    expect(code).toBe(0);
    expect(await readFile(join(cwd, "config", "decrypted", "content.es.yaml"), "utf8")).toBe(
      await readFile(fixtureEs, "utf8"),
    );
    expect(lines.join("\n")).not.toContain("couple:");
  });

  it("rotates the key and invalidates the old key", async () => {
    const cwd = await createWorkspace();
    expect((await run(cwd, ["encrypt"])).code).toBe(0);
    const oldKey = await readKey(cwd);
    const oldVerifier = await readGenerated(cwd, "verifier.json");
    const oldEs = await readGenerated(cwd, "content.es.enc");

    const { code } = await run(cwd, ["rotate"]);

    expect(code).toBe(0);
    expect(await readKey(cwd)).not.toBe(oldKey);
    expect(await readGenerated(cwd, "verifier.json")).not.toEqual(oldVerifier);
    const newEs = await readGenerated(cwd, "content.es.enc");
    expect(newEs.ciphertext).not.toBe(oldEs.ciphertext);

    const parsedOldKey = await parseKey(oldKey);
    expect(parsedOldKey.ok).toBe(true);
    if (parsedOldKey.ok) {
      expect((await decryptContent(parsedOldKey.value, newEs)).ok).toBe(false);
    }
  });

  it("does not rotate the key when content is invalid", async () => {
    const cwd = await createWorkspace();
    expect((await run(cwd, ["encrypt"])).code).toBe(0);
    const oldKey = await readKey(cwd);
    await writeFile(join(cwd, "config", "content.en.yaml"), "private-value: [");

    const { code } = await run(cwd, ["rotate"]);

    expect(code).toBe(1);
    expect(await readKey(cwd)).toBe(oldKey);
  });

  it("rejects invalid content without leaking it", async () => {
    const cwd = await createWorkspace();
    await writeFile(join(cwd, "config", "content.es.yaml"), "private-value: [");

    const { code, lines } = await run(cwd, ["encrypt"]);

    expect(code).toBe(1);
    expect(lines.join("\n")).not.toContain("private-value");
    await expect(access(join(cwd, "public", "generated", "content.es.enc"))).rejects.toThrow();
  });

  it("uses CONTENT_KEY without writing a key file", async () => {
    const cwd = await createWorkspace();
    const key = encodeBase64Url(crypto.getRandomValues(new Uint8Array(32)));

    const { code } = await run(cwd, ["encrypt"], { CONTENT_KEY: key });

    expect(code).toBe(0);
    await expect(access(join(cwd, "config", "key.txt"))).rejects.toThrow();
    expect(await readGenerated(cwd, "verifier.json")).toHaveProperty("value");
  });

  it("requires the environment key to be unset for rotation", async () => {
    const cwd = await createWorkspace();
    const key = encodeBase64Url(crypto.getRandomValues(new Uint8Array(32)));

    const { code, lines } = await run(cwd, ["rotate"], { CONTENT_KEY: key });

    expect(code).toBe(1);
    expect(lines.join("\n")).toContain("CONTENT_KEY must be unset");
  });

  it("rejects a missing key on decrypt and an invalid language", async () => {
    const cwd = await createWorkspace();

    expect((await run(cwd, ["decrypt", "es"])).code).toBe(1);
    expect((await run(cwd, ["decrypt", "fr"])).code).toBe(1);
  });

  it("rejects an invalid environment key", async () => {
    const cwd = await createWorkspace();

    const { code, lines } = await run(cwd, ["encrypt"], { CONTENT_KEY: "not-a-key" });

    expect(code).toBe(1);
    expect(lines.join("\n")).not.toContain("not-a-key");
  });
});
