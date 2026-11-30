// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkDist, runCheckDist } from "./check-dist";

const repoRoot = process.cwd();
const tmpRoot = join(repoRoot, "tmp");
let baseDir = "";

beforeAll(async () => {
  await mkdir(tmpRoot, { recursive: true });
  baseDir = await mkdtemp(join(tmpRoot, "f3-check-dist-"));
});

afterAll(async () => {
  if (baseDir) {
    await rm(baseDir, { recursive: true, force: true });
  }
});

const createWorkspace = async (): Promise<string> => mkdtemp(join(baseDir, "case-"));

const writeTree = async (root: string, files: Record<string, string>): Promise<void> => {
  for (const [relativePath, content] of Object.entries(files)) {
    const file = join(root, relativePath);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, content);
  }
};

describe("checkDist", () => {
  it("accepts app runtime, public assets, and encrypted artifacts", async () => {
    const cwd = await createWorkspace();
    await writeTree(cwd, {
      "dist/index.html": "<!doctype html>",
      "dist/assets/index-123.js": "console.log('app');",
      "dist/assets/logo.svg": "<svg />",
      "dist/assets/ambient-01-a1b2c3.mp3": "",
      "dist/assets/ambient-02-a1b2c3.mp3": "",
      "dist/generated/content.es.enc": "{}",
      "dist/generated/content.en.enc": "{}",
      "dist/generated/content.manifest.json": "{}",
      "dist/generated/verifier.json": "{}",
      "dist/generated/branding/branding.manifest.json": "{}",
      "dist/generated/branding/favicon.svg": "<svg />",
      "dist/generated/branding/apple-touch-icon.png": "",
      "dist/generated/branding/og.png": "",
    });

    expect(await checkDist({ cwd })).toEqual({ ok: true });
  });

  it("rejects tests, fixtures, tools, config, plaintext, keys, and coverage", async () => {
    const cwd = await createWorkspace();
    await writeTree(cwd, {
      "dist/index.html": "<!doctype html>",
      "dist/assets/app.test.js": "",
      "dist/tools/encrypt.js": "",
      "dist/config/content.es.yaml": "version: 1",
      "dist/nested/content.yaml": "version: 1",
      "dist/key.txt": "secret",
      "dist/certs/key.pem": "secret",
      "dist/.env": "SECRET=1",
      "dist/coverage/index.html": "",
      "dist/__fixtures__/content.json": "{}",
      "dist/private/notes.txt": "overlay",
    });

    const result = await checkDist({ cwd });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual(
        expect.arrayContaining([
          "Forbidden dist entry: assets/app.test.js.",
          "Forbidden dist entry: tools.",
          "Forbidden dist entry: config.",
          "Forbidden dist entry: nested/content.yaml.",
          "Forbidden dist entry: key.txt.",
          "Forbidden dist entry: certs/key.pem.",
          "Forbidden dist entry: .env.",
          "Forbidden dist entry: coverage.",
          "Forbidden dist entry: __fixtures__.",
          "Forbidden dist entry: private.",
        ]),
      );
    }
  });

  it("reports a missing dist directory", async () => {
    const cwd = await createWorkspace();
    expect(await checkDist({ cwd })).toEqual({
      ok: false,
      errors: ["dist/ was not found."],
    });
  });

  it("runs as a CLI check", async () => {
    const cwd = await createWorkspace();
    await writeTree(cwd, { "dist/index.html": "<!doctype html>" });
    const lines: string[] = [];

    expect(await runCheckDist({ cwd, stdout: (line) => lines.push(line) })).toBe(0);
    expect(lines.join("\n")).toContain("app runtime");

    await writeTree(cwd, { "dist/tools/encrypt.js": "" });
    expect(await runCheckDist({ cwd, stdout: () => undefined })).toBe(1);
  });
});
