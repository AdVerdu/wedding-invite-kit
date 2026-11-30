export const RSVP_NAMES_STORAGE_KEY = "wedding-invite:rsvp:names";

export type RsvpStorage = Pick<Storage, "getItem" | "setItem">;

export function getSessionStorage(): RsvpStorage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

export function readRsvpNames(storage: RsvpStorage | null | undefined): string[] {
  try {
    const raw = storage?.getItem(RSVP_NAMES_STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const value = JSON.parse(raw) as unknown;
    if (!Array.isArray(value)) {
      return [];
    }

    return value
      .filter((entry): entry is string => typeof entry === "string")
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);
  } catch {
    return [];
  }
}

export function appendRsvpName(storage: RsvpStorage | null | undefined, name: string): string[] {
  const trimmed = name.trim();
  const names = readRsvpNames(storage);
  if (trimmed.length === 0) {
    return names;
  }

  const next = [...names, trimmed];
  try {
    storage?.setItem(RSVP_NAMES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    return next;
  }
  return next;
}
