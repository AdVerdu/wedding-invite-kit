import { readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";

const FORBIDDEN_SEGMENTS = new Set([
  "__fixtures__",
  "__tests__",
  "tools",
  "config",
  "coverage",
  "private",
]);
const FORBIDDEN_EXTENSIONS = [".yaml", ".yml", ".pem", ".key"];
const FORBIDDEN_NAMES = new Set(["key.txt"]);

export type CheckDistOptions = {
  cwd?: string;
  dist?: string;
  stdout?: (line: string) => void;
};

export type CheckDistResult = { ok: true } | { ok: false; errors: string[] };

const isNodeError = (error: unknown): error is NodeJS.ErrnoException =>
  typeof error === "object" && error !== null && "code" in error;

const isForbiddenFile = (name: string): boolean => {
  if (FORBIDDEN_NAMES.has(name) || name.startsWith(".env")) {
    return true;
  }
  if (name.includes(".test.") || name.includes(".spec.")) {
    return true;
  }
  return FORBIDDEN_EXTENSIONS.some((extension) => name.endsWith(extension));
};

const walk = async (directory: string, root: string, found: string[]): Promise<void> => {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const fullPath = join(directory, entry.name);
    const relativePath = relative(root, fullPath);

    if (entry.isDirectory()) {
      if (FORBIDDEN_SEGMENTS.has(entry.name)) {
        found.push(relativePath);
        continue;
      }
      await walk(fullPath, root, found);
      continue;
    }

    if (isForbiddenFile(entry.name)) {
      found.push(relativePath);
    }
  }
};

export async function checkDist(options: CheckDistOptions = {}): Promise<CheckDistResult> {
  const cwd = options.cwd ?? process.cwd();
  const dist = options.dist ?? join(cwd, "dist");
  const found: string[] = [];

  try {
    await walk(dist, dist, found);
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") {
      return { ok: false, errors: ["dist/ was not found."] };
    }
    return { ok: false, errors: ["dist/ could not be inspected."] };
  }

  return found.length === 0
    ? { ok: true }
    : {
        ok: false,
        errors: found.sort().map((entry) => `Forbidden dist entry: ${entry.split(sep).join("/")}.`),
      };
}

export async function runCheckDist(options: CheckDistOptions = {}): Promise<number> {
  const log = options.stdout ?? ((line: string) => console.log(line));
  const result = await checkDist(options);

  if (result.ok) {
    log("dist/ contains app runtime, public assets, and encrypted artifacts only.");
    return 0;
  }

  for (const error of result.errors) {
    log(`Error: ${error}`);
  }
  return 1;
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  process.exitCode = await runCheckDist();
}
