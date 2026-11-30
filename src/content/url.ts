export function isSafeHref(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "mailto:";
  } catch {
    return false;
  }
}

const TALLY_EMBED_PATH = /^\/embed\/([A-Za-z0-9]+)\/?$/;

export function tallyFormId(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.hostname !== "tally.so") {
      return null;
    }
    return TALLY_EMBED_PATH.exec(url.pathname)?.[1] ?? null;
  } catch {
    return null;
  }
}

export function isTallyUrl(value: string): boolean {
  return tallyFormId(value) !== null;
}
