// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkAudio, runAudioCheck } from "./audio";

const repoRoot = process.cwd();
const tmpRoot = join(repoRoot, "tmp");
let baseDir = "";

beforeAll(async () => {
  await mkdir(tmpRoot, { recursive: true });
  baseDir = await mkdtemp(join(tmpRoot, "f10-audio-"));
});

afterAll(async () => {
  await rm(baseDir, { recursive: true, force: true });
});

const createAudioDir = async (count = 4): Promise<{ cwd: string; dir: string }> => {
  const cwd = await mkdtemp(join(baseDir, "case-"));
  const dir = join(cwd, "src", "assets", "audio");
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "SOURCES.md"), "# Sources\n");
  for (let index = 1; index <= count; index += 1) {
    await writeFile(
      join(dir, `ambient-${String(index).padStart(2, "0")}.mp3`),
      Buffer.concat([Buffer.from([0xff, 0xfb, 0x98, 0xc4]), Buffer.alloc(1000)]),
    );
  }
  return { cwd, dir };
};

describe("audio build check", () => {
  it("accepts the complete four-track baseline and ignores provenance", async () => {
    const { cwd, dir } = await createAudioDir();
    const result = await checkAudio({ cwd, dir });

    expect(result).toEqual({ ok: true, totalBytes: 4016, trackCount: 4 });
  });

  it("accepts 1 and 5 tracks", async () => {
    const one = await createAudioDir(1);
    expect(await checkAudio(one)).toEqual({ ok: true, totalBytes: 1004, trackCount: 1 });

    const five = await createAudioDir(5);
    expect(await checkAudio(five)).toEqual({ ok: true, totalBytes: 5020, trackCount: 5 });
  });

  it("accepts a missing directory and an empty directory as optional audio", async () => {
    const cwd = await mkdtemp(join(baseDir, "case-"));
    expect(await checkAudio({ cwd, dir: join(cwd, "missing") })).toEqual({
      ok: true,
      totalBytes: 0,
      trackCount: 0,
    });

    const empty = await createAudioDir(0);
    expect(await checkAudio(empty)).toEqual({ ok: true, totalBytes: 0, trackCount: 0 });
  });

  it("rejects more than five tracks", async () => {
    const { cwd, dir } = await createAudioDir(6);
    const result = await checkAudio({ cwd, dir });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain("Too many audio files (6; maximum 5).");
    }
  });

  it("reports unexpected files without silently dropping them", async () => {
    const { cwd, dir } = await createAudioDir();
    await writeFile(join(dir, "notes.txt"), "extra");

    const result = await checkAudio({ cwd, dir });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain('Unexpected audio file "notes.txt".');
    }
  });

  it("reports an empty file", async () => {
    const { cwd, dir } = await createAudioDir();
    await writeFile(join(dir, "ambient-01.mp3"), "");

    const result = await checkAudio({ cwd, dir });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain('Audio file "ambient-01.mp3" is empty.');
    }
  });

  it("runs as a CLI check", async () => {
    const { cwd, dir } = await createAudioDir();
    const lines: string[] = [];

    expect(await runAudioCheck({ cwd, dir, stdout: (line) => lines.push(line) })).toBe(0);
    expect(lines.join("\n")).toContain("4 tracks, 4016 B");

    const empty = await createAudioDir(0);
    const emptyLines: string[] = [];
    expect(await runAudioCheck({ ...empty, stdout: (line) => emptyLines.push(line) })).toBe(0);
    expect(emptyLines.join("\n")).toContain("optional and absent (0 tracks)");

    await writeFile(join(dir, "notes.txt"), "extra");
    expect(await runAudioCheck({ cwd, dir, stdout: () => undefined })).toBe(1);
  });
});
