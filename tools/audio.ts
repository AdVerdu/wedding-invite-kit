import type { Dirent } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import {
  AUDIO_ASSET_DIRECTORY,
  AUDIO_BUDGET,
  AUDIO_PROVENANCE_FILE,
  AUDIO_TRACK_MAX,
  AUDIO_TRACK_MIN,
} from "../src/audio/spec";
import { type AudioFileInput, validateAudioCatalog } from "../src/audio/validate";

const HEADER_BYTES = 8192;

export type AudioCheckOptions = {
  cwd?: string;
  dir?: string;
  stdout?: (line: string) => void;
};

export type AudioCheckResult =
  | { ok: true; totalBytes: number; trackCount: number }
  | { ok: false; errors: string[] };

const isNodeError = (error: unknown): error is NodeJS.ErrnoException =>
  typeof error === "object" && error !== null && "code" in error;

const displayPath = (cwd: string, file: string): string => relative(cwd, file).split(sep).join("/");

const readAudioFiles = async (
  cwd: string,
  dir: string,
  errors: string[],
): Promise<AudioFileInput[]> => {
  let entries: Dirent[];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") {
      return [];
    }
    errors.push(`Audio assets directory ${displayPath(cwd, dir)} could not be read.`);
    return [];
  }

  const files: AudioFileInput[] = [];
  for (const entry of entries) {
    if (entry.name === AUDIO_PROVENANCE_FILE) {
      continue;
    }
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      errors.push(`Unexpected audio entry "${entry.name}" is a directory.`);
      continue;
    }
    if (!entry.name.toLowerCase().endsWith(".mp3")) {
      errors.push(`Unexpected audio file "${entry.name}".`);
      continue;
    }

    try {
      const data = await readFile(path);
      files.push({
        name: entry.name,
        bytes: data.length,
        header: data.subarray(0, HEADER_BYTES),
      });
    } catch {
      errors.push(`Audio file ${displayPath(cwd, path)} could not be read.`);
    }
  }
  return files;
};

export async function checkAudio(options: AudioCheckOptions = {}): Promise<AudioCheckResult> {
  const cwd = options.cwd ?? process.cwd();
  const dir = options.dir ?? join(cwd, AUDIO_ASSET_DIRECTORY);
  const errors: string[] = [];
  const files = await readAudioFiles(cwd, dir, errors);

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const validation = validateAudioCatalog(files, { allowEmpty: true });
  return validation.ok ? { ...validation, trackCount: files.length } : validation;
}

export async function runAudioCheck(options: AudioCheckOptions = {}): Promise<number> {
  const log = options.stdout ?? ((line: string) => console.log(line));
  const result = await checkAudio(options);

  if (result.ok) {
    if (result.totalBytes === 0) {
      log("Audio assets are optional and absent (0 tracks).");
      return 0;
    }
    log(
      `Audio assets are valid (${result.trackCount} tracks, ${result.totalBytes} B; allowed ${AUDIO_TRACK_MIN}-${AUDIO_TRACK_MAX}; target ~500 KB, guard ${AUDIO_BUDGET.maxTotalBytes} B).`,
    );
    return 0;
  }

  for (const error of result.errors) {
    log(`Error: ${error}`);
  }
  return 1;
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  process.exitCode = await runAudioCheck();
}
