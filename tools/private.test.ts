// @vitest-environment node
import { execFileSync } from "node:child_process";
import {
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decryptContent } from "../src/secure/decrypt";
import { parseKey } from "../src/secure/key";
import { checkDist } from "./check-dist";
import { runPrivate } from "./private";

const root = process.cwd();
let scratch: string;

beforeAll(async () => {
  await mkdir(join(root, "tmp"), { recursive: true });
  scratch = await mkdtemp(join(root, "tmp", "private-tests-"));
});

afterAll(async () => {
  await rm(scratch, { recursive: true, force: true });
});

async function checkout(): Promise<string> {
  const cwd = await mkdtemp(join(scratch, "checkout-"));
  execFileSync("git", ["init", "--quiet"], { cwd });
  await cp(join(root, ".gitignore"), join(cwd, ".gitignore"));
  return cwd;
}

async function write(cwd: string, path: string, value: string | Uint8Array): Promise<void> {
  const file = join(cwd, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, value);
}

async function content(overlay: string): Promise<string> {
  const fixtures = join(root, "src/content/__fixtures__");
  const spanish = await readFile(join(fixtures, "content.es.yaml"), "utf8");
  await write(overlay, "content/content.es.yaml", spanish);
  await cp(join(fixtures, "content.en.yaml"), join(overlay, "content/content.en.yaml"));
  return spanish;
}

describe("private overlay", () => {
  it("creates an ignored scaffold and preserves an existing key and inputs", async () => {
    const cwd = await checkout();
    const overlay = join(cwd, "private");
    const output: string[] = [];
    const options = { cwd, env: {}, stdout: (line: string) => output.push(line) };
    expect(await runPrivate(["init"], options)).toBe(0);
    expect((await readdir(overlay)).sort()).toEqual([
      "README.md",
      "audio",
      "branding",
      "content",
      "key.txt",
      "scene",
    ]);
    const keyFile = join(overlay, "key.txt");
    const key = (await readFile(keyFile, "utf8")).trim();
    expect((await parseKey(key)).ok).toBe(true);
    expect((await stat(keyFile)).mode & 0o777).toBe(0o600);
    const spanish = await content(overlay);
    expect(await runPrivate(["init"], options)).toBe(0);
    expect((await readFile(keyFile, "utf8")).trim()).toBe(key);
    expect(await readFile(join(overlay, "content/content.es.yaml"), "utf8")).toBe(spanish);
    expect(output.join("\n")).not.toContain(key);
  });

  it("refuses an unignored destination or an ignored destination already in Git", async () => {
    const cwd = await checkout();
    const overlay = join(cwd, "private");
    const output: string[] = [];
    const options = { cwd, env: {}, stdout: (line: string) => output.push(line) };
    expect(await runPrivate(["init"], options)).toBe(0);
    await content(overlay);
    await write(overlay, "scene/scene.json", "{}");
    await writeFile(
      join(cwd, ".gitignore"),
      `${await readFile(join(cwd, ".gitignore"), "utf8")}\n!/src/assets/scene/\n`,
    );
    expect(await runPrivate(["build"], options)).toBe(1);
    expect(output.at(-1)).toContain("src/assets/scene/scene.json");
    await writeFile(
      join(cwd, ".gitignore"),
      `${await readFile(join(cwd, ".gitignore"), "utf8")}\n!/src/assets/scene/\n`,
    );
    await write(overlay, "scene/extra.json", "{}");
    await cp(join(root, ".gitignore"), join(cwd, ".gitignore"));
    expect(await runPrivate(["build"], options)).toBe(1);
    expect(output.at(-1)).toContain("Unexpected overlay entry");
    await rm(join(overlay, "scene/extra.json"));
    await cp(join(root, ".gitignore"), join(cwd, ".gitignore"));
    await write(cwd, "src/assets/scene/scene.json", "{}");
    execFileSync("git", ["add", "-f", "src/assets/scene/scene.json"], { cwd });
    expect(await runPrivate(["build"], options)).toBe(1);
    expect(output.at(-1)).toContain("src/assets/scene/scene.json");
    expect(await readdir(cwd)).not.toContain("tmp");
  });

  it("uses a separate overlay and only publishes the checked distribution", async () => {
    const cwd = await checkout();
    const overlay = await mkdtemp(join(scratch, "overlay-"));
    for (const path of [
      "index.html",
      "package.json",
      "tsconfig.json",
      "vite.config.ts",
      "public",
      "src",
      "tools",
      "demo",
    ]) {
      await cp(join(root, path), join(cwd, path), { recursive: true });
    }
    await symlink(join(root, "node_modules"), join(cwd, "node_modules"), "dir");
    await write(cwd, "src/assets/scene/welcome.splat", "old local scene");
    await write(cwd, "public/generated/stale.txt", "old generated output");
    const output: string[] = [];
    const env = {
      ...process.env,
      PRIVATE_DIR: overlay,
      CONTENT_DIR: "demo",
      CONTENT_KEY: (await readFile(join(root, "demo/key.txt"), "utf8")).trim(),
      SITE_URL: "https://preview.example.test",
      INVITE_BASE_URL: "https://preview.example.test/",
    };
    const options = { cwd, env, stdout: (line: string) => output.push(line) };
    expect(await runPrivate(["init"], options)).toBe(0);
    const spanish = await content(overlay);
    const key = (await readFile(join(overlay, "key.txt"), "utf8")).trim();
    await write(
      overlay,
      "audio/fake.mp3",
      Buffer.concat([Buffer.from([0xff, 0xfb, 0x98, 0xc4]), Buffer.alloc(5000)]),
    );
    await write(overlay, "audio/SOURCES.md", "# Synthetic audio source\n");
    await write(overlay, "scene/ATTRIBUTION.txt", "Synthetic scene attribution.\n");
    const icon =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="4"/></svg>';
    await write(overlay, "branding/icon.svg", icon);

    expect(await runPrivate(["build"], options), output.at(-1)).toBe(0);
    const build = output.find((line) => line.startsWith("Private build: "));
    const dist = join(cwd, build?.slice("Private build: ".length) ?? "missing");
    expect(await readdir(dirname(dist))).toEqual(["dist"]);
    expect(await checkDist({ dist })).toEqual({ ok: true });
    const parsedKey = await parseKey(key);
    expect(parsedKey.ok).toBe(true);
    if (!parsedKey.ok) throw new Error("The generated key was invalid.");
    const envelope = JSON.parse(await readFile(join(dist, "generated/content.es.enc"), "utf8"));
    expect(await decryptContent(parsedKey.value, envelope)).toEqual({ ok: true, value: spanish });
    expect(await readFile(join(dist, "generated/branding/favicon.svg"), "utf8")).toBe(icon);
    const assets = await readdir(join(dist, "assets"));
    expect(assets.some((name) => /^fake-.*\.mp3$/.test(name))).toBe(true);
    expect(assets.some((name) => name.includes("welcome"))).toBe(false);
    expect(await readdir(join(dist, "generated"))).not.toContain("stale.txt");
    expect(await readFile(join(cwd, "src/assets/scene/welcome.splat"), "utf8")).toBe(
      "old local scene",
    );
    expect(await readFile(join(cwd, "public/generated/stale.txt"), "utf8")).toBe(
      "old generated output",
    );
    expect(await readFile(join(overlay, "content/content.es.yaml"), "utf8")).toBe(spanish);
    expect(output.at(-1)).toBe(`Guest URL: https://preview.example.test/#k=${key}`);

    await write(cwd, "public/private/notes.txt", "a misplaced local file");
    output.length = 0;
    expect(await runPrivate(["build"], options)).toBe(1);
    expect(await readdir(join(cwd, "tmp"))).toEqual([basename(dirname(dist))]);
    expect(output).toEqual(["Error: Private build failed. No new upload directory was produced."]);
  }, 30_000);
});
