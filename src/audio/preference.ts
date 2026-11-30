export const AUDIO_MUTED_STORAGE_KEY = "wedding-invite.audio.muted";

export type MutedStorage = Pick<Storage, "getItem" | "setItem">;

export function readMutedPreference(
  storage: Pick<Storage, "getItem"> | null | undefined,
): boolean | null {
  if (!storage) {
    return null;
  }
  try {
    const value = storage.getItem(AUDIO_MUTED_STORAGE_KEY);
    if (value === "true") {
      return true;
    }
    if (value === "false") {
      return false;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeMutedPreference(
  storage: Pick<Storage, "setItem"> | null | undefined,
  muted: boolean,
): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(AUDIO_MUTED_STORAGE_KEY, muted ? "true" : "false");
  } catch {
    return;
  }
}

export function resolveInitialMuted(persistedMuted: boolean | null, saveData: boolean): boolean {
  return saveData || persistedMuted === true;
}
