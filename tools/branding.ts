import { copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import {
  BRANDING_MANIFEST_FILE,
  BRANDING_PUBLIC_DIR,
  BRANDING_SLOTS,
  BRANDING_SPECS,
  candidateFor,
} from "../src/branding/spec";
import {
  BRANDING_MANIFEST_VERSION,
  type BrandingAsset,
  type BrandingManifest,
  type BrandingSlot,
} from "../src/branding/types";
import { validateBrandingAsset } from "../src/branding/validate";

export type BrandingSelection = {
  slot: BrandingSlot;
  source: "default" | "override";
  sourceFile: string;
  outputFile: string;
  asset: BrandingAsset;
};

export type ResolveBrandingOptions = {
  cwd?: string;
  overridesDir?: string;
  defaultsDir?: string;
  outputDir?: string;
  write?: boolean;
  stdout?: (line: string) => void;
};

export type ResolveBrandingResult = {
  manifest: BrandingManifest;
  selections: BrandingSelection[];
};

export class BrandingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BrandingError";
  }
}

const isNodeError = (error: unknown): error is NodeJS.ErrnoException =>
  typeof error === "object" && error !== null && "code" in error;

const displayPath = (cwd: string, file: string): string => relative(cwd, file).split(sep).join("/");

const listDirectory = async (directory: string, label: string): Promise<Map<string, boolean>> => {
  try {
    const entries = await readdir(directory, { withFileTypes: true });
    return new Map(entries.map((entry) => [entry.name, entry.isDirectory()]));
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") {
      return new Map();
    }
    if (isNodeError(error) && error.code === "ENOTDIR") {
      throw new BrandingError(`${label} must be a directory.`);
    }
    throw new BrandingError(`${label} could not be read.`);
  }
};

const resolveSlot = async (
  slot: BrandingSlot,
  cwd: string,
  overridesDir: string,
  overrides: Map<string, boolean>,
  defaultsDir: string,
): Promise<BrandingSelection> => {
  const spec = BRANDING_SPECS[slot];
  for (const name of overrides.keys()) {
    if (!name.startsWith(`${spec.prefix}.`)) {
      continue;
    }
    if (!candidateFor(slot, name)) {
      throw new BrandingError(
        `Invalid branding override ${displayPath(cwd, join(overridesDir, name))}: unsupported file extension.`,
      );
    }
  }

  const selected = spec.candidates.find((candidate) => overrides.has(candidate.file));
  const source = selected ? "override" : "default";
  const sourceFile = selected ? selected.file : spec.defaultFile;
  const sourcePath =
    source === "override" ? join(overridesDir, sourceFile) : join(defaultsDir, sourceFile);

  if (source === "override" && overrides.get(sourceFile) === true) {
    throw new BrandingError(
      `Invalid branding override ${displayPath(cwd, sourcePath)}: expected a file, found a directory.`,
    );
  }

  let bytes: Uint8Array;
  try {
    bytes = await readFile(sourcePath);
  } catch {
    if (source === "default") {
      throw new BrandingError(`Default branding asset ${displayPath(cwd, sourcePath)} is missing.`);
    }
    throw new BrandingError(`Branding override ${displayPath(cwd, sourcePath)} could not be read.`);
  }

  const validation = validateBrandingAsset(slot, sourceFile, bytes);
  if (!validation.ok) {
    const label = source === "default" ? "Default branding asset" : "Invalid branding override";
    throw new BrandingError(
      `${label} ${displayPath(cwd, sourcePath)}: ${validation.reasons.join(" ")}`,
    );
  }

  const outputFile = spec.output[validation.format];
  return {
    slot,
    source,
    sourceFile,
    outputFile,
    asset: {
      path: `${BRANDING_PUBLIC_DIR}/${outputFile}`,
      type: validation.mime,
    },
  };
};

export async function resolveBranding(
  options: ResolveBrandingOptions = {},
): Promise<ResolveBrandingResult> {
  const cwd = options.cwd ?? process.cwd();
  const overridesDir = options.overridesDir ?? join(cwd, "config", "branding");
  const defaultsDir = options.defaultsDir ?? join(cwd, "src", "branding", "defaults");
  const outputDir = options.outputDir ?? join(cwd, "public", "generated", "branding");
  const log = options.stdout ?? (() => undefined);

  const overrides = await listDirectory(overridesDir, "config/branding");
  const selections: BrandingSelection[] = [];
  for (const slot of BRANDING_SLOTS) {
    selections.push(await resolveSlot(slot, cwd, overridesDir, overrides, defaultsDir));
  }

  const assetFor = (slot: BrandingSlot): BrandingAsset => {
    const selection = selections.find((entry) => entry.slot === slot);
    if (!selection) {
      throw new BrandingError(`Branding slot ${slot} was not resolved.`);
    }
    return selection.asset;
  };

  const manifest: BrandingManifest = {
    version: BRANDING_MANIFEST_VERSION,
    favicon: assetFor("favicon"),
    appleTouchIcon: assetFor("appleTouchIcon"),
    socialImage: assetFor("socialImage"),
  };

  if (options.write !== false) {
    await rm(outputDir, { recursive: true, force: true });
    await mkdir(outputDir, { recursive: true });
    for (const selection of selections) {
      const from =
        selection.source === "override"
          ? join(overridesDir, selection.sourceFile)
          : join(defaultsDir, selection.sourceFile);
      await copyFile(from, join(outputDir, selection.outputFile));
    }
    await writeFile(
      join(outputDir, BRANDING_MANIFEST_FILE),
      `${JSON.stringify(manifest, null, 2)}\n`,
    );
  }

  for (const selection of selections) {
    log(
      `Branding ${selection.slot}: ${selection.source} ${selection.sourceFile} -> ${selection.asset.path}`,
    );
  }

  return { manifest, selections };
}

export async function runBrandingCli(
  argv: readonly string[] = process.argv.slice(2),
  stdout: (line: string) => void = (line) => console.log(line),
): Promise<number> {
  const command = argv[0] ?? "prepare";
  if (command !== "prepare" && command !== "check") {
    stdout("Usage: tsx tools/branding.ts [prepare|check]");
    return 1;
  }

  try {
    const result = await resolveBranding({ write: command === "prepare", stdout });
    stdout(
      command === "prepare"
        ? "Branding assets are ready."
        : `Branding assets are valid (${result.selections.length} slots).`,
    );
    return 0;
  } catch (error) {
    stdout(`Error: ${error instanceof Error ? error.message : "Branding assets are invalid."}`);
    return 1;
  }
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  process.exitCode = await runBrandingCli();
}
