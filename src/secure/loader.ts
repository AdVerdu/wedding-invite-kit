import type { ContentError } from "../content/errors";
import { normalizeLanguage } from "../content/languages";
import { parseContentYaml } from "../content/parse";
import type { Content, SupportedLanguage } from "../content/types";
import { validateContent } from "../content/validate";
import { decryptContent } from "./decrypt";
import { parseKey } from "./key";
import { verifyVerifier } from "./verifier";

export const KEY_STORAGE_KEY = "wedding-invite:key";
const FRAGMENT_KEY = "k";
const DEFAULT_ARTIFACT_BASE = "/generated";

export type KeyStorage = Pick<Storage, "getItem" | "setItem">;
export type FetchLike = (input: string) => Promise<Response>;
export type LoaderLocation = {
  pathname: string;
  search: string;
  hash: string;
};

export type LoadSecureContentOptions = {
  language?: string | null;
  location?: LoaderLocation | null;
  storage?: KeyStorage | null;
  fetch?: FetchLike;
  artifactBase?: string;
  replaceUrl?: (url: string) => void;
};

export type LoaderErrorCode = "unauthorized" | "content_unavailable" | "invalid_content";

export type LoaderError = {
  code: LoaderErrorCode;
  message: string;
  details?: readonly ContentError[];
};

export type LoadedContent = {
  content: Content;
  language: SupportedLanguage;
};

export type LoaderResult =
  | { ok: true; value: LoadedContent }
  | { ok: false; errors: LoaderError[] };

const unauthorized = (): LoaderResult => ({
  ok: false,
  errors: [
    {
      code: "unauthorized",
      message: "The invitation key is missing or invalid.",
    },
  ],
});

const unavailable = (): LoaderResult => ({
  ok: false,
  errors: [
    {
      code: "content_unavailable",
      message: "The invitation content is unavailable.",
    },
  ],
});

const invalidContent = (errors: readonly ContentError[]): LoaderResult => ({
  ok: false,
  errors: [
    {
      code: "invalid_content",
      message: "The invitation content is invalid.",
      details: errors,
    },
  ],
});

export function keyFromHash(hash: string): string | null {
  const fragment = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!fragment) {
    return null;
  }
  return new URLSearchParams(fragment).get(FRAGMENT_KEY);
}

const currentLocation = (): LoaderLocation | null => {
  if (typeof globalThis.location === "undefined") {
    return null;
  }
  return {
    pathname: globalThis.location.pathname,
    search: globalThis.location.search,
    hash: globalThis.location.hash,
  };
};

const currentStorage = (): KeyStorage | null => {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
};

const replaceCurrentUrl = (url: string): void => {
  try {
    globalThis.history.replaceState(null, "", url);
  } catch {
    return;
  }
};

const rememberKey = (storage: KeyStorage | null, key: string): void => {
  try {
    storage?.setItem(KEY_STORAGE_KEY, key);
  } catch {
    return;
  }
};

const readJson = async (fetchFn: FetchLike, url: string): Promise<unknown | null> => {
  try {
    const response = await fetchFn(url);
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
};

const artifactUrl = (base: string, file: string): string => `${base.replace(/\/+$/, "")}/${file}`;

export async function loadSecureContent(
  options: LoadSecureContentOptions = {},
): Promise<LoaderResult> {
  const language = normalizeLanguage(options.language ?? null);
  const location = options.location === undefined ? currentLocation() : options.location;
  const storage = options.storage === undefined ? currentStorage() : options.storage;
  const fetchFn = options.fetch ?? ((input) => fetch(input));
  const replaceUrl = options.replaceUrl ?? replaceCurrentUrl;
  const artifactBase = options.artifactBase ?? DEFAULT_ARTIFACT_BASE;

  const fragmentKey = location ? keyFromHash(location.hash) : null;
  if (location && fragmentKey !== null) {
    replaceUrl(`${location.pathname}${location.search}`);
  }

  const rawKey = fragmentKey ?? storage?.getItem(KEY_STORAGE_KEY) ?? null;
  if (!rawKey) {
    return unauthorized();
  }

  const parsedKey = await parseKey(rawKey);
  if (!parsedKey.ok) {
    return unauthorized();
  }

  if (fragmentKey !== null) {
    rememberKey(storage, fragmentKey);
  }

  const verifier = await readJson(fetchFn, artifactUrl(artifactBase, "verifier.json"));
  if (verifier === null) {
    return unavailable();
  }

  const verified = await verifyVerifier(parsedKey.value, verifier);
  if (!verified.ok) {
    return unauthorized();
  }

  const encrypted = await readJson(fetchFn, artifactUrl(artifactBase, `content.${language}.enc`));
  if (encrypted === null) {
    return unavailable();
  }

  const decrypted = await decryptContent(parsedKey.value, encrypted);
  if (!decrypted.ok) {
    return unavailable();
  }

  const parsed = parseContentYaml(decrypted.value);
  if (!parsed.ok) {
    return invalidContent(parsed.errors);
  }

  const validated = validateContent(parsed.value);
  if (!validated.ok) {
    return invalidContent(validated.errors);
  }

  return {
    ok: true,
    value: {
      content: validated.value,
      language,
    },
  };
}
