import { describe, expect, it } from "vitest";
import { type AudioFileInput, findMp3Frame, parseMp3Frame, validateAudioCatalog } from "./validate";

const MP3_32K_MONO = Uint8Array.from([0xff, 0xfb, 0x98, 0xc4]);
const MP3_32K_STEREO = Uint8Array.from([0xff, 0xfb, 0x98, 0x04]);
const MP3_44K_MONO = Uint8Array.from([0xff, 0xfb, 0x90, 0xc4]);
const ID3 = Uint8Array.from([0x49, 0x44, 0x33, 0x04, 0x00, 0x00]);

const file = (
  name: string,
  bytes = 1000,
  header: Uint8Array | undefined = MP3_32K_MONO,
): AudioFileInput => ({ name, bytes, header });

const files = (count: number, bytes = 1000): AudioFileInput[] =>
  Array.from({ length: count }, (_, index) => file(`track-${index + 1}.mp3`, bytes));

describe("MP3 frame inspection", () => {
  it("parses the accepted 32 kHz mono baseline", () => {
    expect(parseMp3Frame(MP3_32K_MONO)).toEqual({
      version: 1,
      sampleRate: 32_000,
      mono: true,
    });
    expect(findMp3Frame(Uint8Array.from([0, 0, ...MP3_32K_MONO]))).toEqual({
      version: 1,
      sampleRate: 32_000,
      mono: true,
    });
  });

  it("rejects reserved and invalid headers", () => {
    expect(parseMp3Frame(Uint8Array.from([0, 0, 0, 0]))).toBeNull();
    expect(parseMp3Frame(MP3_32K_MONO, 2)).toBeNull();
    expect(findMp3Frame(Uint8Array.from([0, 0, 0]))).toBeNull();
  });
});

describe("audio catalog validation", () => {
  it("accepts 1, 4, and 5 valid tracks", () => {
    expect(validateAudioCatalog(files(1))).toEqual({ ok: true, totalBytes: 1000 });
    expect(validateAudioCatalog(files(4))).toEqual({ ok: true, totalBytes: 4000 });
    expect(validateAudioCatalog(files(5))).toEqual({ ok: true, totalBytes: 5000 });
  });

  it("allows an empty catalog only when requested", () => {
    expect(validateAudioCatalog([], { allowEmpty: true })).toEqual({
      ok: true,
      totalBytes: 0,
    });

    const result = validateAudioCatalog([]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual(["At least 1 audio file is required."]);
    }
  });

  it("rejects more than five tracks", () => {
    const result = validateAudioCatalog(files(6));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain("Too many audio files (6; maximum 5).");
    }
  });

  it("reports duplicate file inputs and wrong extensions", () => {
    const duplicate = validateAudioCatalog([file("one.mp3"), file("one.mp3")]);
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.errors).toContain('Duplicate audio file input "one.mp3".');
    }

    const wrongExtension = validateAudioCatalog([file("one.wav")]);
    expect(wrongExtension.ok).toBe(false);
    if (!wrongExtension.ok) {
      expect(wrongExtension.errors).toContain('Audio file "one.wav" must use the .mp3 extension.');
    }
  });

  it("rejects empty and oversized single files", () => {
    const empty = validateAudioCatalog([file("one.mp3", 0, undefined)]);
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.errors).toContain('Audio file "one.mp3" is empty.');
    }

    const oversized = validateAudioCatalog([file("one.mp3", 240_001)]);
    expect(oversized.ok).toBe(false);
    if (!oversized.ok) {
      expect(oversized.errors).toContain(
        'Audio file "one.mp3" is too large (240001 B; maximum 240000 B).',
      );
    }
  });

  it("rejects a total payload above the guard", () => {
    const result = validateAudioCatalog(files(4, 200_000));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain("Audio payload is too large (800000 B; maximum 600000 B).");
    }
  });

  it("rejects ID3 metadata and non-baseline frames", () => {
    const id3 = validateAudioCatalog([file("one.mp3", 1000, ID3)]);
    expect(id3.ok).toBe(false);
    if (!id3.ok) {
      expect(id3.errors).toContain('Audio file "one.mp3" must not contain ID3 metadata.');
    }

    const stereo = validateAudioCatalog([file("one.mp3", 1000, MP3_32K_STEREO)]);
    expect(stereo.ok).toBe(false);
    if (!stereo.ok) {
      expect(stereo.errors).toContain('Audio file "one.mp3" must be mono.');
    }

    const wrongRate = validateAudioCatalog([file("one.mp3", 1000, MP3_44K_MONO)]);
    expect(wrongRate.ok).toBe(false);
    if (!wrongRate.ok) {
      expect(wrongRate.errors).toContain('Audio file "one.mp3" must be 32 kHz (found 44100 Hz).');
    }

    const invalid = validateAudioCatalog([file("one.mp3", 1000, Uint8Array.from([0, 0, 0, 0]))]);
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.errors).toContain('Audio file "one.mp3" is not a valid MP3 frame.');
    }
  });
});
