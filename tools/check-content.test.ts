// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkContentArtifacts, runCheckContent } from "./check-content";
import { createVerifierEnvelope, encryptContent, generateKey } from "./encrypt";

const repoRoot = process.cwd();
const tmpRoot = join(repoRoot, "tmp");
let baseDir = "";

beforeAll(async () => {
  await mkdir(tmpRoot, { recursive: true });
  baseDir = await mkdtemp(join(tmpRoot, "f3-check-content-"));
});

afterAll(async () => {
  if (baseDir) {
    await rm(baseDir, { recursive: true, force: true });
  }
});

const createWorkspace = async (): Promise<string> => mkdtemp(join(baseDir, "case-"));

const writeArtifacts = async (cwd: string): Promise<void> => {
  const key = generateKey();
  const verifier = await createVerifierEnvelope(key);
  const es = await encryptContent(key, "version: 1\n");
  const en = await encryptContent(key, "version: 1\n");
  const generated = join(cwd, "public", "generated");
  await mkdir(generated, { recursive: true });
  await writeFile(join(generated, "verifier.json"), JSON.stringify(verifier));
  await writeFile(join(generated, "content.es.enc"), JSON.stringify(es));
  await writeFile(join(generated, "content.en.enc"), JSON.stringify(en));
  await writeFile(
    join(generated, "content.manifest.json"),
    JSON.stringify({
      version: 1,
      languages: ["es", "en"],
      rsvp: { es: true, en: false },
    }),
  );
};

const patchGenerated = async (
  cwd: string,
  file: string,
  patch: (value: Record<string, unknown>) => void,
): Promise<void> => {
  const path = join(cwd, "public", "generated", file);
  const value = JSON.parse(await readFile(path, "utf8")) as Record<string, unknown>;
  patch(value);
  await writeFile(path, JSON.stringify(value));
};

describe("checkContentArtifacts", () => {
  it("accepts valid artifacts without needing the key", async () => {
    const cwd = await createWorkspace();
    await writeArtifacts(cwd);

    expect(await checkContentArtifacts({ cwd })).toEqual({ ok: true });
  });

  it("reports missing artifacts", async () => {
    const cwd = await createWorkspace();

    const result = await checkContentArtifacts({ cwd });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual(
        expect.arrayContaining([
          "verifier.json is missing.",
          "content.manifest.json is missing.",
          "content.es.enc is missing.",
          "content.en.enc is missing.",
        ]),
      );
    }
  });

  it("rejects a manifest with no configured form", async () => {
    const cwd = await createWorkspace();
    await writeArtifacts(cwd);
    await patchGenerated(cwd, "content.manifest.json", (value) => {
      value.rsvp = { es: false, en: false };
    });

    const result = await checkContentArtifacts({ cwd });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain(
        "content.manifest.json: At least one language must have an RSVP form.",
      );
    }
  });

  it("rejects a manifest whose languages do not match", async () => {
    const cwd = await createWorkspace();
    await writeArtifacts(cwd);
    await patchGenerated(cwd, "content.manifest.json", (value) => {
      value.languages = ["es"];
    });

    const result = await checkContentArtifacts({ cwd });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain('content.manifest.json: Missing language "en".');
    }
  });

  it("reports a malformed manifest", async () => {
    const cwd = await createWorkspace();
    await writeArtifacts(cwd);
    await writeFile(join(cwd, "public", "generated", "content.manifest.json"), "{");

    const result = await checkContentArtifacts({ cwd });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain("content.manifest.json is invalid.");
    }
  });

  it("rejects an invalid verifier signature", async () => {
    const cwd = await createWorkspace();
    await writeArtifacts(cwd);
    await patchGenerated(cwd, "verifier.json", (value) => {
      value.value = "short";
    });

    const result = await checkContentArtifacts({ cwd });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain("verifier.json has an invalid signature.");
    }
  });

  it("rejects invalid encrypted content", async () => {
    const cwd = await createWorkspace();
    await writeArtifacts(cwd);
    await patchGenerated(cwd, "content.es.enc", (value) => {
      value.iv = "short";
    });

    const result = await checkContentArtifacts({ cwd });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain("content.es.enc has an invalid IV.");
    }
  });

  it("runs as a CLI check", async () => {
    const cwd = await createWorkspace();
    await writeArtifacts(cwd);
    const lines: string[] = [];

    expect(await runCheckContent({ cwd, stdout: (line) => lines.push(line) })).toBe(0);
    expect(lines.join("\n")).toContain("ready");

    const missingCwd = await createWorkspace();
    expect(await runCheckContent({ cwd: missingCwd, stdout: () => undefined })).toBe(1);
  });
});
