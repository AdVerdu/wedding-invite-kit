import { describe, expect, it, vi } from "vitest";
import {
  AUDIO_MUTED_STORAGE_KEY,
  readMutedPreference,
  resolveInitialMuted,
  writeMutedPreference,
} from "./preference";

const storageWith = (value: string | null) => ({
  getItem: vi.fn(() => value),
});

const brokenRead = {
  getItem: vi.fn(() => {
    throw new Error("blocked");
  }),
};

const brokenWrite = {
  setItem: vi.fn(() => {
    throw new Error("blocked");
  }),
};

describe("audio mute preference", () => {
  it("reads only the namespaced boolean", () => {
    const storage = storageWith("true");
    expect(readMutedPreference(storage)).toBe(true);
    expect(readMutedPreference(storageWith("false"))).toBe(false);
    expect(readMutedPreference(storageWith("yes"))).toBeNull();
    expect(readMutedPreference(storageWith(null))).toBeNull();
    expect(readMutedPreference(null)).toBeNull();
    expect(storage.getItem).toHaveBeenCalledWith(AUDIO_MUTED_STORAGE_KEY);
  });

  it("ignores storage read and write failures", () => {
    expect(readMutedPreference(brokenRead)).toBeNull();
    expect(() => writeMutedPreference(brokenWrite, true)).not.toThrow();
    expect(() => writeMutedPreference(null, true)).not.toThrow();
  });

  it("writes only the boolean value", () => {
    const storage = { setItem: vi.fn() };
    writeMutedPreference(storage, true);
    writeMutedPreference(storage, false);

    expect(storage.setItem).toHaveBeenNthCalledWith(1, AUDIO_MUTED_STORAGE_KEY, "true");
    expect(storage.setItem).toHaveBeenNthCalledWith(2, AUDIO_MUTED_STORAGE_KEY, "false");
  });

  it("defaults to muted on saveData and honours explicit persistence", () => {
    expect(resolveInitialMuted(null, false)).toBe(false);
    expect(resolveInitialMuted(null, true)).toBe(true);
    expect(resolveInitialMuted(false, true)).toBe(true);
    expect(resolveInitialMuted(true, false)).toBe(true);
    expect(resolveInitialMuted(false, false)).toBe(false);
  });
});
