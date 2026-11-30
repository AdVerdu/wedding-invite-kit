import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseContentManifest } from "../src/content/manifest";
import {
  decodeBase64Url,
  parseEncryptedEnvelope,
  parseVerifierEnvelope,
} from "../src/secure/format";

const LANGUAGES = ["es", "en"] as const;
const SIGNATURE_BYTES = 32;
const IV_BYTES = 12;

export type CheckContentOptions = {
  cwd?: string;
  artifactBase?: string;
  stdout?: (line: string) => void;
};

export type CheckContentResult = { ok: true } | { ok: false; errors: string[] };

const isNodeError = (error: unknown): error is NodeJS.ErrnoException =>
  typeof error === "object" && error !== null && "code" in error;

const readJson = async (file: string, label: string): Promise<unknown | null> => {
  try {
    return JSON.parse(await readFile(file, "utf8")) as unknown;
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") {
      return null;
    }
    throw new Error(`${label} is invalid.`);
  }
};

const validateVerifier = (value: unknown): string[] => {
  const parsed = parseVerifierEnvelope(value);
  if (!parsed.ok) {
    return ["verifier.json has an invalid envelope."];
  }

  const signature = decodeBase64Url(parsed.value.value);
  if (!signature || signature.length !== SIGNATURE_BYTES) {
    return ["verifier.json has an invalid signature."];
  }

  return [];
};

const validateEncrypted = (value: unknown, language: string): string[] => {
  const parsed = parseEncryptedEnvelope(value);
  if (!parsed.ok) {
    return [`content.${language}.enc has an invalid envelope.`];
  }

  const iv = decodeBase64Url(parsed.value.iv);
  if (!iv || iv.length !== IV_BYTES) {
    return [`content.${language}.enc has an invalid IV.`];
  }

  const ciphertext = decodeBase64Url(parsed.value.ciphertext);
  if (!ciphertext || ciphertext.length === 0) {
    return [`content.${language}.enc has invalid ciphertext.`];
  }

  return [];
};

export async function checkContentArtifacts(
  options: CheckContentOptions = {},
): Promise<CheckContentResult> {
  const cwd = options.cwd ?? process.cwd();
  const generated = options.artifactBase ?? join(cwd, "public", "generated");
  const errors: string[] = [];

  try {
    const verifier = await readJson(join(generated, "verifier.json"), "verifier.json");
    if (verifier === null) {
      errors.push("verifier.json is missing.");
    } else {
      errors.push(...validateVerifier(verifier));
    }

    const manifest = await readJson(
      join(generated, "content.manifest.json"),
      "content.manifest.json",
    );
    if (manifest === null) {
      errors.push("content.manifest.json is missing.");
    } else {
      const parsed = parseContentManifest(manifest);
      if (!parsed.ok) {
        errors.push(...parsed.errors.map((error) => `content.manifest.json: ${error}`));
      }
    }

    for (const language of LANGUAGES) {
      const file = `content.${language}.enc`;
      const encrypted = await readJson(join(generated, file), file);
      if (encrypted === null) {
        errors.push(`${file} is missing.`);
      } else {
        errors.push(...validateEncrypted(encrypted, language));
      }
    }
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "Content artifacts are invalid.");
  }

  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}

export async function runCheckContent(options: CheckContentOptions = {}): Promise<number> {
  const log = options.stdout ?? ((line: string) => console.log(line));
  const result = await checkContentArtifacts(options);

  if (result.ok) {
    log("Content artifacts are ready.");
    return 0;
  }

  for (const error of result.errors) {
    log(`Error: ${error}`);
  }
  return 1;
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  process.exitCode = await runCheckContent();
}
