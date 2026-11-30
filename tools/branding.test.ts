// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveBranding } from "./branding";

const repoRoot = process.cwd();
const tmpRoot = join(repoRoot, "tmp");
const defaultsDir = join(repoRoot, "src", "branding", "defaults");
let baseDir = "";

beforeAll(async () => {
  await mkdir(tmpRoot, { recursive: true });
  baseDir = await mkdtemp(join(tmpRoot, "f8-branding-"));
});

afterAll(async () => {
  if (baseDir) {
    await rm(baseDir, { recursive: true, force: true });
  }
});

const png = (width: number, height: number): Uint8Array => {
  const bytes = Buffer.alloc(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write("IHDR", 12, "ascii");
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
};

const jpeg = (width: number, height: number): Uint8Array =>
  Uint8Array.from([
    0xff,
    0xd8,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    0x03,
    0x01,
    0x22,
    0x00,
    0x02,
    0x11,
    0x01,
    0x03,
    0x11,
    0x01,
    0xff,
    0xd9,
  ]);

const svg = (): Uint8Array =>
  new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"></svg>');

const createCase = async (): Promise<string> => mkdtemp(join(baseDir, "case-"));

const writeAssets = async (root: string, files: Record<string, Uint8Array>): Promise<void> => {
  const directory = join(root, "config", "branding");
  await mkdir(directory, { recursive: true });
  for (const [name, bytes] of Object.entries(files)) {
    await writeFile(join(directory, name), bytes);
  }
};

const resolve = (cwd: string) =>
  resolveBranding({
    cwd,
    defaultsDir,
    outputDir: join(cwd, "public", "generated", "branding"),
    stdout: () => undefined,
  });

const exists = async (file: string): Promise<boolean> => {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
};

describe("branding resolution", () => {
  it("uses all defaults when the override folder is missing", async () => {
    const cwd = await createCase();
    const result = await resolve(cwd);

    expect(result.selections.map((selection) => selection.source)).toEqual([
      "default",
      "default",
      "default",
    ]);
    expect(result.manifest).toEqual({
      version: 1,
      favicon: { path: "/generated/branding/favicon.svg", type: "image/svg+xml" },
      appleTouchIcon: {
        path: "/generated/branding/apple-touch-icon.png",
        type: "image/png",
      },
      socialImage: { path: "/generated/branding/og.png", type: "image/png" },
    });
    expect(await exists(join(cwd, "public", "generated", "branding", "favicon.svg"))).toBe(true);
    expect(await exists(join(cwd, "public", "generated", "branding", "og.png"))).toBe(true);
  });

  it("uses all defaults when the override folder is empty and ignores unknown files", async () => {
    const cwd = await createCase();
    await writeAssets(cwd, { "notes.txt": new TextEncoder().encode("ignore me") });

    const result = await resolve(cwd);
    expect(result.selections.map((selection) => selection.source)).toEqual([
      "default",
      "default",
      "default",
    ]);
  });

  it("resolves a full custom set", async () => {
    const cwd = await createCase();
    await writeAssets(cwd, {
      "icon.png": png(192, 192),
      "apple-touch-icon.png": png(180, 180),
      "og.jpg": jpeg(1200, 630),
    });

    const result = await resolve(cwd);
    expect(result.manifest).toEqual({
      version: 1,
      favicon: { path: "/generated/branding/favicon.png", type: "image/png" },
      appleTouchIcon: {
        path: "/generated/branding/apple-touch-icon.png",
        type: "image/png",
      },
      socialImage: { path: "/generated/branding/og.jpg", type: "image/jpeg" },
    });
    expect(result.selections.every((selection) => selection.source === "override")).toBe(true);
  });

  it("falls back per slot for a partial custom set", async () => {
    const cwd = await createCase();
    await writeAssets(cwd, { "og.png": png(1200, 630) });

    const result = await resolve(cwd);
    expect(result.selections.map((selection) => selection.source)).toEqual([
      "default",
      "default",
      "override",
    ]);
    expect(result.manifest.favicon.path).toBe("/generated/branding/favicon.svg");
    expect(result.manifest.socialImage.path).toBe("/generated/branding/og.png");
  });

  it("uses documented variant precedence", async () => {
    const cwd = await createCase();
    await writeAssets(cwd, {
      "icon.svg": svg(),
      "icon.png": png(10, 10),
      "og.png": png(1200, 630),
      "og.jpg": jpeg(10, 10),
    });

    const result = await resolve(cwd);
    expect(result.manifest.favicon).toEqual({
      path: "/generated/branding/favicon.svg",
      type: "image/svg+xml",
    });
    expect(result.manifest.socialImage).toEqual({
      path: "/generated/branding/og.png",
      type: "image/png",
    });
  });

  it("fails on an invalid present override and does not package it", async () => {
    const cwd = await createCase();
    await writeAssets(cwd, { "icon.png": png(200, 190) });

    await expect(resolve(cwd)).rejects.toThrow(/icon\.png/);
    expect(await exists(join(cwd, "public", "generated", "branding"))).toBe(false);
  });

  it("fails on an unsupported slot extension", async () => {
    const cwd = await createCase();
    await writeAssets(cwd, { "icon.gif": png(192, 192) });

    await expect(resolve(cwd)).rejects.toThrow(/unsupported file extension/i);
  });

  it("writes a non-PII manifest and selected files", async () => {
    const cwd = await createCase();
    await resolve(cwd);
    const output = join(cwd, "public", "generated", "branding");
    const source = await readFile(join(output, "branding.manifest.json"), "utf8");

    expect(source).not.toMatch(/Ana|Luis|2027|tally|field_|key/i);
    expect(JSON.parse(source).version).toBe(1);
  });
});
