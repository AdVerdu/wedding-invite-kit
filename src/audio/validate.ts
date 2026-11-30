import { AUDIO_BUDGET, AUDIO_TRACK_MAX, AUDIO_TRACK_MIN } from "./spec";

export type AudioFileInput = {
  readonly name: string;
  readonly bytes: number;
  readonly header?: Uint8Array;
};

export type AudioCatalogValidation =
  | { ok: true; totalBytes: number }
  | { ok: false; errors: string[] };

export type AudioCatalogOptions = {
  readonly allowEmpty?: boolean;
  readonly minTracks?: number;
  readonly maxTracks?: number;
};

export type Mp3Frame = {
  version: 1 | 2 | 2.5;
  sampleRate: number;
  mono: boolean;
};

const SAMPLE_RATES = {
  1: [44_100, 48_000, 32_000],
  2: [22_050, 24_000, 16_000],
  2.5: [11_025, 12_000, 8_000],
} as const;

export function parseMp3Frame(bytes: Uint8Array, offset = 0): Mp3Frame | null {
  if (offset < 0 || offset + 4 > bytes.length) {
    return null;
  }

  const header =
    ((bytes[offset] ?? 0) << 24) |
    ((bytes[offset + 1] ?? 0) << 16) |
    ((bytes[offset + 2] ?? 0) << 8) |
    (bytes[offset + 3] ?? 0);

  if (header >>> 21 !== 0x7ff) {
    return null;
  }

  const versionBits = (header >>> 19) & 0b11;
  const layerBits = (header >>> 17) & 0b11;
  const bitrateIndex = (header >>> 12) & 0b1111;
  const sampleRateIndex = (header >>> 10) & 0b11;
  const channelMode = (header >>> 6) & 0b11;

  if (versionBits === 0b01 || layerBits !== 0b01 || bitrateIndex === 0b1111) {
    return null;
  }
  if (sampleRateIndex === 0b11) {
    return null;
  }

  const version = versionBits === 0b11 ? 1 : versionBits === 0b10 ? 2 : 2.5;
  const sampleRate = SAMPLE_RATES[version][sampleRateIndex];
  if (sampleRate === undefined) {
    return null;
  }

  return { version, sampleRate, mono: channelMode === 0b11 };
}

export function findMp3Frame(bytes: Uint8Array): Mp3Frame | null {
  const limit = Math.min(bytes.length - 4, 8192);
  for (let offset = 0; offset <= limit; offset += 1) {
    if (bytes[offset] !== 0xff) {
      continue;
    }
    const frame = parseMp3Frame(bytes, offset);
    if (frame) {
      return frame;
    }
  }
  return null;
}

const hasId3Tag = (header: Uint8Array): boolean =>
  header[0] === 0x49 && header[1] === 0x44 && header[2] === 0x33;

const validateHeader = (file: AudioFileInput): string[] => {
  const header = file.header;
  if (!header || header.length === 0) {
    return [];
  }

  if (hasId3Tag(header)) {
    return [`Audio file "${file.name}" must not contain ID3 metadata.`];
  }

  const frame = findMp3Frame(header);
  if (!frame) {
    return [`Audio file "${file.name}" is not a valid MP3 frame.`];
  }

  const errors: string[] = [];
  if (!frame.mono) {
    errors.push(`Audio file "${file.name}" must be mono.`);
  }
  if (frame.sampleRate !== 32_000) {
    errors.push(`Audio file "${file.name}" must be 32 kHz (found ${frame.sampleRate} Hz).`);
  }
  return errors;
};

export function validateAudioCatalog(
  files: readonly AudioFileInput[],
  options: AudioCatalogOptions = {},
): AudioCatalogValidation {
  const allowEmpty = options.allowEmpty ?? false;
  const minTracks = options.minTracks ?? AUDIO_TRACK_MIN;
  const maxTracks = options.maxTracks ?? AUDIO_TRACK_MAX;
  const errors: string[] = [];
  const filesByName = new Map<string, AudioFileInput>();

  if (files.length === 0) {
    return allowEmpty
      ? { ok: true, totalBytes: 0 }
      : { ok: false, errors: [`At least ${minTracks} audio file is required.`] };
  }

  if (files.length > maxTracks) {
    errors.push(`Too many audio files (${files.length}; maximum ${maxTracks}).`);
  } else if (files.length < minTracks) {
    errors.push(`At least ${minTracks} audio files are required.`);
  }

  let totalBytes = 0;
  for (const file of files) {
    if (filesByName.has(file.name)) {
      errors.push(`Duplicate audio file input "${file.name}".`);
    }
    filesByName.set(file.name, file);

    if (!file.name.toLowerCase().endsWith(".mp3")) {
      errors.push(`Audio file "${file.name}" must use the .mp3 extension.`);
    }

    totalBytes += file.bytes;
    if (file.bytes <= 0) {
      errors.push(`Audio file "${file.name}" is empty.`);
    } else if (file.bytes > AUDIO_BUDGET.maxTrackBytes) {
      errors.push(
        `Audio file "${file.name}" is too large (${file.bytes} B; maximum ${AUDIO_BUDGET.maxTrackBytes} B).`,
      );
    }
    if (file.header) {
      errors.push(...validateHeader(file));
    }
  }

  if (totalBytes > AUDIO_BUDGET.maxTotalBytes) {
    errors.push(
      `Audio payload is too large (${totalBytes} B; maximum ${AUDIO_BUDGET.maxTotalBytes} B).`,
    );
  }

  return errors.length === 0 ? { ok: true, totalBytes } : { ok: false, errors };
}
