import { spawn, spawnSync } from "node:child_process";
import { constants, type Dirent } from "node:fs";
import {
  copyFile,
  cp,
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { AUDIO_ASSET_DIRECTORY, AUDIO_PROVENANCE_FILE } from "../src/audio/spec";
import { BRANDING_SLOTS, BRANDING_SPECS } from "../src/branding/spec";
import { encodeBase64Url } from "../src/secure/format";
import { runContentCrypto } from "./content-crypto";
import { generateKey } from "./encrypt";

const CONTENT_FILES = ["content.es.yaml", "content.en.yaml"];
const SCENE_FILES = ["welcome.splat", "welcome-2d.webp", "scene.json", "ATTRIBUTION.txt"];
const BRANDING_FILES = BRANDING_SLOTS.flatMap((slot) =>
  BRANDING_SPECS[slot].candidates.map(({ file }) => file),
);
const PROJECT_FILES = [
  "index.html",
  "package.json",
  "tsconfig.json",
  "vite.config.ts",
  "public",
  "src",
  "tools",
];
const SCAFFOLD = `# Local invitation inputs

- \`content/\`: add \`content.es.yaml\` and \`content.en.yaml\` using the template fixtures.
- \`key.txt\`: keep this generated key secret and back it up. Share guest links privately.
- \`scene/\`: optional \`welcome-2d.webp\`, \`welcome.splat\`, and \`scene.json\`.
- \`audio/\`: optional 1–5 mono 32 kHz MP3s without ID3 tags; keep any provenance in \`SOURCES.md\`.
- \`branding/\`: optional favicon, touch icon, and social image. See the template README for sizes.

Keep this directory out of Git. Assets included in the build can be fetched directly.
Run \`npm run private:build\` from the project root (or use the README's Docker command).
`;

type Options = {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  stdout?: (line: string) => void;
};

const missing = (error: unknown): boolean =>
  error instanceof Error && "code" in error && error.code === "ENOENT";

async function canonicalPath(path: string): Promise<string> {
  try {
    return await realpath(path);
  } catch (error) {
    if (!missing(error) || dirname(path) === path) throw error;
    return join(await canonicalPath(dirname(path)), basename(path));
  }
}

function contains(directory: string, path: string): boolean {
  const location = relative(directory, path);
  return location !== ".." && !location.startsWith(`..${sep}`) && !isAbsolute(location);
}

async function gitRoot(path: string): Promise<string | undefined> {
  for (let current = path; ; current = dirname(current)) {
    try {
      await lstat(join(current, ".git"));
      return current;
    } catch (error) {
      if (!missing(error)) throw error;
    }
    if (dirname(current) === current) return undefined;
  }
}

async function requireIgnored(directory: string, paths: string[]): Promise<void> {
  const checkout = await gitRoot(directory);
  if (!checkout) return;
  const candidates = paths.map((path) => relative(checkout, path));
  const result = spawnSync(
    "git",
    ["-c", `safe.directory=${checkout}`, "check-ignore", "-z", "--stdin"],
    {
      cwd: checkout,
      encoding: "utf8",
      input: `${candidates.join("\0")}\0`,
    },
  );
  if (result.error || (result.status !== 0 && result.status !== 1)) {
    throw new Error("Could not check Git ignore rules. Git must be available inside a checkout.");
  }
  const ignored = new Set(result.stdout.split("\0"));
  const unsafe = candidates.filter((path) => !ignored.has(path));
  if (unsafe.length)
    throw new Error(`Private paths must be untracked and ignored by Git: ${unsafe.join(", ")}.`);
}

async function overlayPath(root: string, env: NodeJS.ProcessEnv): Promise<string> {
  const requested = resolve(root, env.PRIVATE_DIR?.trim() || "private");
  const overlay = await canonicalPath(requested);
  if (contains(overlay, root))
    throw new Error("Choose a private overlay that does not contain the project.");
  if (contains(root, overlay) && overlay !== join(root, "private")) {
    throw new Error("Use private/ or an overlay outside the project.");
  }
  if (overlay !== requested) throw new Error("Choose an overlay path that does not use symlinks.");
  return overlay;
}

async function listFiles(
  directory: string,
  allowed: (name: string) => boolean,
  required: string[] = [],
  rejectUnexpected = true,
): Promise<string[]> {
  let entries: Dirent[] = [];
  try {
    const info = await lstat(directory);
    if (!info.isDirectory()) throw new Error(`Expected a regular directory: ${directory}.`);
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (!missing(error)) throw error;
  }
  if (rejectUnexpected && entries.some(({ name }) => !allowed(name))) {
    throw new Error(
      `Unexpected overlay entry in ${directory}. Use only the documented overlay paths.`,
    );
  }
  const files = entries.filter(({ name }) => allowed(name));
  if (files.some((entry) => !entry.isFile())) {
    throw new Error(`Overlay inputs must be regular files: ${directory}.`);
  }
  const names = files.map(({ name }) => name);
  for (const name of required) {
    if (!names.includes(name))
      throw new Error(`Missing required overlay input: ${join(directory, name)}.`);
  }
  return names;
}

async function initOverlay(overlay: string): Promise<void> {
  const key = join(overlay, "key.txt");
  const readme = join(overlay, "README.md");
  await requireIgnored(overlay, [
    key,
    readme,
    ...CONTENT_FILES.map((file) => join(overlay, "content", file)),
  ]);
  for (const folder of ["content", "scene", "audio", "branding"]) {
    const directory = join(overlay, folder);
    try {
      if (!(await lstat(directory)).isDirectory())
        throw new Error(`Overlay path must be a directory: ${directory}.`);
    } catch (error) {
      if (!missing(error)) throw error;
    }
    await mkdir(directory, { recursive: true, mode: 0o700 });
  }
  for (const [file, contents] of [
    [key, `${encodeBase64Url(generateKey())}\n`],
    [readme, SCAFFOLD],
  ] as const) {
    try {
      await writeFile(file, contents, { flag: "wx", mode: 0o600 });
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
      if (!(await lstat(file)).isFile())
        throw new Error(`Overlay inputs must be regular files: ${file}.`);
    }
  }
}

async function overlayFiles(overlay: string): Promise<Map<string, string>> {
  const rootEntries = await readdir(overlay, { withFileTypes: true });
  const rootFolders = ["content", "scene", "audio", "branding"];
  for (const entry of rootEntries) {
    const valid = ["key.txt", "README.md"].includes(entry.name)
      ? entry.isFile()
      : rootFolders.includes(entry.name) && entry.isDirectory();
    if (!valid)
      throw new Error(
        `Unexpected overlay entry: ${entry.name}. Use only the documented overlay paths.`,
      );
  }
  for (const folder of rootFolders) {
    if (!rootEntries.some((entry) => entry.name === folder && entry.isDirectory())) {
      throw new Error(`Missing overlay directory: ${join(overlay, folder)}.`);
    }
  }
  await listFiles(overlay, (name) => name === "key.txt", ["key.txt"], false);
  const files = new Map([[join(overlay, "key.txt"), "config/key.txt"]]);
  const groups = [
    {
      from: "content",
      to: "config",
      allowed: (name: string) => CONTENT_FILES.includes(name),
      required: CONTENT_FILES,
    },
    {
      from: "scene",
      to: "src/assets/scene",
      allowed: (name: string) => SCENE_FILES.includes(name),
    },
    {
      from: "audio",
      to: AUDIO_ASSET_DIRECTORY,
      allowed: (name: string) => name.endsWith(".mp3") || name === AUDIO_PROVENANCE_FILE,
    },
    {
      from: "branding",
      to: "config/branding",
      allowed: (name: string) => BRANDING_FILES.includes(name),
    },
  ];
  for (const { from, to, allowed, required } of groups) {
    const directory = join(overlay, from);
    for (const name of await listFiles(directory, allowed, required)) {
      files.set(join(directory, name), `${to}/${name}`);
    }
  }
  return files;
}

async function runBuild(cwd: string, env: NodeJS.ProcessEnv): Promise<void> {
  await new Promise<void>((success, failure) => {
    const child = spawn("npm", ["run", "build"], { cwd, env, stdio: "inherit" });
    child.on("error", failure);
    child.on("close", (code) => {
      if (code === 0) success();
      else failure(new Error("Private build failed. No new upload directory was produced."));
    });
  });
}

async function buildOverlay(
  root: string,
  overlay: string,
  env: NodeJS.ProcessEnv,
  log: (line: string) => void,
): Promise<void> {
  const files = await overlayFiles(overlay);
  await requireIgnored(overlay, [...files.keys()]);
  const tmp = join(root, "tmp");
  await requireIgnored(root, [
    ...Array.from(files.values(), (file) => join(root, file)),
    join(root, "public/generated/content.es.enc"),
    join(root, "public/generated/content.en.enc"),
    join(root, "public/generated/verifier.json"),
    join(root, "public/generated/content.manifest.json"),
    join(root, "public/generated/branding/branding.manifest.json"),
    join(tmp, ".private-build-probe"),
  ]);
  if ((await canonicalPath(tmp)) !== tmp)
    throw new Error("Build scratch directory tmp/ must not be a symlink.");
  const key = (await readFile(join(overlay, "key.txt"), "utf8")).trim();
  const demoKey = (await readFile(join(root, "demo", "key.txt"), "utf8")).trim();
  if (!key || key === demoKey)
    throw new Error("Use a private key generated with private:init, not the public demo key.");

  await mkdir(tmp, { recursive: true });
  const output = await mkdtemp(join(tmp, "private-build-"));
  const work = join(output, "work");
  const excluded = ["src/assets/audio", "src/assets/scene", "public/generated"].map((path) =>
    join(root, path),
  );
  const buildEnv = {
    ...env,
    CONTENT_DIR: "config",
    CONTENT_KEY: "",
    INVITE_BASE_URL: env.INVITE_BASE_URL?.trim() || "http://localhost:4173/",
  };
  let guestUrl = "";
  try {
    await requireIgnored(root, [
      ...Array.from(files.values(), (file) => join(work, file)),
      join(output, "dist/index.html"),
    ]);
    for (const path of PROJECT_FILES) {
      await cp(join(root, path), join(work, path), {
        recursive: true,
        filter: async (source) =>
          !excluded.some((directory) => contains(directory, source)) &&
          !(await lstat(source)).isSymbolicLink(),
      });
    }
    for (const [source, target] of files) {
      const destination = join(work, target);
      await mkdir(dirname(destination), { recursive: true, mode: 0o700 });
      if (target === "config/key.txt") {
        await writeFile(destination, `${key}\n`, { flag: "wx", mode: 0o600 });
      } else {
        await copyFile(source, destination, constants.COPYFILE_EXCL);
      }
    }
    await symlink(join(root, "node_modules"), join(work, "node_modules"), "dir");
    const code = await runContentCrypto(["encrypt"], {
      cwd: work,
      env: buildEnv,
      stdout: (line) => {
        guestUrl = line;
      },
    });
    if (code !== 0) throw new Error(guestUrl.replace(/^Error: /, ""));
    await runBuild(work, buildEnv);
    await rename(join(work, "dist"), join(output, "dist"));
  } catch (error) {
    await rm(output, { recursive: true, force: true });
    throw error;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
  log(`Private build: ${relative(root, join(output, "dist"))}`);
  log(guestUrl);
}

export async function runPrivate(args: string[], options: Options = {}): Promise<number> {
  const log = options.stdout ?? console.log;
  const env = options.env ?? process.env;
  try {
    const [command] = args;
    if (args.length !== 1 || (command !== "init" && command !== "build")) {
      throw new Error("Usage: private <init|build>.");
    }
    const root = await realpath(options.cwd ?? process.cwd());
    const overlay = await overlayPath(root, env);
    if (command === "init") {
      await initOverlay(overlay);
      log(`Private overlay ready: ${overlay}`);
    } else {
      await buildOverlay(root, overlay, env, log);
    }
    return 0;
  } catch (error) {
    log(`Error: ${error instanceof Error ? error.message : "Unexpected error."}`);
    return 1;
  }
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  process.exitCode = await runPrivate(process.argv.slice(2));
}
