import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { ContentError } from "../src/content/errors";
import { buildContentManifest, type ContentManifest } from "../src/content/manifest";
import { parseContentYaml } from "../src/content/parse";
import type { Content } from "../src/content/types";
import { validateContent } from "../src/content/validate";
import { validateContentSet } from "../src/content/validate-set";
import { decryptContent } from "../src/secure/decrypt";
import { decodeBase64Url, encodeBase64Url } from "../src/secure/format";
import { parseKey } from "../src/secure/key";
import { createVerifierEnvelope, encryptContent, generateKey, KEY_BYTES } from "./encrypt";

const LANGUAGES = ["es", "en"] as const;
type Language = (typeof LANGUAGES)[number];

export type CliOptions = {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  stdout?: (line: string) => void;
};

type KeyMaterial = {
  raw: Uint8Array<ArrayBuffer>;
  encoded: string;
  source: "env" | "file";
};

class CliError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CliError";
  }
}

const contentDir = (env: NodeJS.ProcessEnv): string => env.CONTENT_DIR?.trim() || "config";

const paths = (cwd: string, config = "config") => ({
  config: join(cwd, config),
  generated: join(cwd, "public", "generated"),
  key: join(cwd, config, "key.txt"),
  decrypted: join(cwd, config, "decrypted"),
});

const isLanguage = (value: string | undefined): value is Language =>
  value === "es" || value === "en";

const isNodeError = (error: unknown): error is NodeJS.ErrnoException =>
  typeof error === "object" && error !== null && "code" in error;

const formatContentErrors = (errors: readonly ContentError[]): string =>
  errors.map((error) => `${error.path}: ${error.code}`).join("; ");

const parseKeyBytes = (encoded: string): Uint8Array<ArrayBuffer> => {
  const raw = decodeBase64Url(encoded);
  if (!raw || raw.length !== KEY_BYTES) {
    throw new CliError("The key must be 32 bytes encoded as base64url.");
  }
  return raw;
};

const readKeyFile = async (cwd: string, env: NodeJS.ProcessEnv): Promise<string | null> => {
  try {
    return (await readFile(paths(cwd, contentDir(env)).key, "utf8")).trim();
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") {
      return null;
    }
    throw new CliError("The key file could not be read.");
  }
};

const writeKeyFile = async (
  cwd: string,
  env: NodeJS.ProcessEnv,
  encoded: string,
): Promise<void> => {
  const target = paths(cwd, contentDir(env));
  await mkdir(target.config, { recursive: true });
  await writeFile(target.key, `${encoded}\n`, { mode: 0o600 });
  await chmod(target.key, 0o600).catch(() => undefined);
};

const loadKey = async (
  cwd: string,
  env: NodeJS.ProcessEnv,
  generateIfMissing: boolean,
): Promise<KeyMaterial> => {
  const envKey = env.CONTENT_KEY?.trim();
  if (envKey) {
    return { raw: parseKeyBytes(envKey), encoded: envKey, source: "env" };
  }

  const fileKey = await readKeyFile(cwd, env);
  if (fileKey) {
    return { raw: parseKeyBytes(fileKey), encoded: fileKey, source: "file" };
  }

  if (!generateIfMissing) {
    throw new CliError("The key file was not found.");
  }

  const raw = generateKey();
  const encoded = encodeBase64Url(raw);
  await writeKeyFile(cwd, env, encoded);
  return { raw, encoded, source: "file" };
};

type ReadContent = {
  source: string;
  content: Content;
};

type ContentBundle = {
  es: string;
  en: string;
  manifest: ContentManifest;
};

const readContent = async (
  cwd: string,
  env: NodeJS.ProcessEnv,
  language: Language,
): Promise<ReadContent> => {
  const file = join(paths(cwd, contentDir(env)).config, `content.${language}.yaml`);
  let source: string;

  try {
    source = await readFile(file, "utf8");
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") {
      throw new CliError(`Content file not found: ${contentDir(env)}/content.${language}.yaml.`);
    }
    throw new CliError(
      `Content file could not be read: ${contentDir(env)}/content.${language}.yaml.`,
    );
  }

  const parsed = parseContentYaml(source);
  if (!parsed.ok) {
    throw new CliError(`Invalid content.${language}.yaml: ${formatContentErrors(parsed.errors)}.`);
  }

  const validated = validateContent(parsed.value);
  if (!validated.ok) {
    throw new CliError(
      `Invalid content.${language}.yaml: ${formatContentErrors(validated.errors)}.`,
    );
  }

  return { source, content: validated.value };
};

const readJsonFile = async (file: string): Promise<unknown> => {
  try {
    return JSON.parse(await readFile(file, "utf8")) as unknown;
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") {
      throw new CliError("The encrypted content file was not found.");
    }
    throw new CliError("The encrypted content file is invalid.");
  }
};

const serialize = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

const writeGenerated = async (
  cwd: string,
  es: unknown,
  en: unknown,
  verifier: unknown,
  manifest: ContentManifest,
): Promise<void> => {
  const generated = paths(cwd).generated;
  await mkdir(generated, { recursive: true });
  await Promise.all([
    writeFile(join(generated, "content.es.enc"), serialize(es)),
    writeFile(join(generated, "content.en.enc"), serialize(en)),
    writeFile(join(generated, "verifier.json"), serialize(verifier)),
    writeFile(join(generated, "content.manifest.json"), serialize(manifest)),
  ]);
};

const guestUrl = (env: NodeJS.ProcessEnv, encodedKey: string): string => {
  const base = env.INVITE_BASE_URL?.trim() || "http://localhost:5173/";
  const url = new URL(base);
  url.hash = `k=${encodedKey}`;
  return url.toString();
};

const readAllContent = async (cwd: string, env: NodeJS.ProcessEnv): Promise<ContentBundle> => {
  const es = await readContent(cwd, env, "es");
  const en = await readContent(cwd, env, "en");
  const set = validateContentSet({ es: es.content, en: en.content });
  if (!set.ok) {
    throw new CliError(`Invalid content set: ${formatContentErrors(set.errors)}.`);
  }

  return {
    es: es.source,
    en: en.source,
    manifest: buildContentManifest(set.value),
  };
};

const writeEncrypted = async (
  cwd: string,
  key: KeyMaterial,
  env: NodeJS.ProcessEnv,
  content: ContentBundle,
  log: (line: string) => void,
): Promise<void> => {
  const verifier = await createVerifierEnvelope(key.raw);
  const esEnvelope = await encryptContent(key.raw, content.es);
  const enEnvelope = await encryptContent(key.raw, content.en);

  await writeGenerated(cwd, esEnvelope, enEnvelope, verifier, content.manifest);
  log(`Guest URL: ${guestUrl(env, key.encoded)}`);
};

const encryptCommand = async (
  cwd: string,
  env: NodeJS.ProcessEnv,
  log: (line: string) => void,
): Promise<void> => {
  const content = await readAllContent(cwd, env);
  const key = await loadKey(cwd, env, true);
  await writeEncrypted(cwd, key, env, content, log);
};

const decryptCommand = async (
  cwd: string,
  env: NodeJS.ProcessEnv,
  language: string | undefined,
  log: (line: string) => void,
): Promise<void> => {
  if (!isLanguage(language)) {
    throw new CliError("Usage: content:decrypt -- <es|en>.");
  }

  const key = await loadKey(cwd, env, false);
  const parsedKey = await parseKey(key.encoded);
  if (!parsedKey.ok) {
    throw new CliError("The key could not be imported.");
  }

  const envelope = await readJsonFile(join(paths(cwd).generated, `content.${language}.enc`));
  const decrypted = await decryptContent(parsedKey.value, envelope);
  if (!decrypted.ok) {
    throw new CliError("The content could not be decrypted.");
  }

  const target = paths(cwd, contentDir(env));
  const output = join(target.decrypted, `content.${language}.yaml`);
  await mkdir(target.decrypted, { recursive: true });
  await writeFile(output, decrypted.value, { mode: 0o600 });
  await chmod(output, 0o600).catch(() => undefined);
  log(`Decrypted content written to ${contentDir(env)}/decrypted/content.${language}.yaml.`);
};

const rotateCommand = async (
  cwd: string,
  env: NodeJS.ProcessEnv,
  log: (line: string) => void,
): Promise<void> => {
  if (env.CONTENT_KEY?.trim()) {
    throw new CliError("CONTENT_KEY must be unset to rotate the key.");
  }

  const content = await readAllContent(cwd, env);
  const raw = generateKey();
  const encoded = encodeBase64Url(raw);
  await writeKeyFile(cwd, env, encoded);
  await writeEncrypted(cwd, { raw, encoded, source: "file" }, env, content, log);
};

export async function runContentCrypto(args: string[], options: CliOptions = {}): Promise<number> {
  const cwd = options.cwd ?? process.cwd();
  const env = options.env ?? process.env;
  const log = options.stdout ?? ((line: string) => console.log(line));
  const [command, ...rest] = args;

  try {
    switch (command) {
      case "encrypt":
        await encryptCommand(cwd, env, log);
        return 0;
      case "decrypt":
        await decryptCommand(cwd, env, rest[0], log);
        return 0;
      case "rotate":
        await rotateCommand(cwd, env, log);
        return 0;
      default:
        throw new CliError("Usage: content-crypto <encrypt|decrypt|rotate> [language].");
    }
  } catch (error) {
    log(`Error: ${error instanceof CliError ? error.message : "Unexpected error."}`);
    return 1;
  }
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  process.exitCode = await runContentCrypto(process.argv.slice(2));
}
