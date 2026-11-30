import { spawn } from "node:child_process";
import { cp, mkdir, readdir, readFile, rm, symlink } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";

const PRIVATE_PATHS = new Set([
  ".git",
  ".vite",
  "AGENTS.md",
  "OKF",
  "config",
  "coverage",
  "dist",
  "node_modules",
  "public/generated",
  "tmp",
]);

const PRIVATE_FILES = new Set([
  "src/assets/audio/SOURCES.md",
  "src/assets/scene/ATTRIBUTION.txt",
  "src/assets/scene/scene.json",
  "src/assets/scene/welcome-2d.webp",
  "src/assets/scene/welcome.splat",
]);

export const shouldCopyDemoPath = (root: string, source: string): boolean => {
  const path = relative(root, source).split(sep).join("/");
  if (!path) {
    return true;
  }
  if (PRIVATE_PATHS.has(path) || [...PRIVATE_PATHS].some((entry) => path.startsWith(`${entry}/`))) {
    return false;
  }
  if (path === "src/assets/audio" || path.startsWith("src/assets/audio/")) {
    return false;
  }
  if (PRIVATE_FILES.has(path)) {
    return false;
  }
  if (path === ".env" || path.startsWith(".env.")) {
    return false;
  }
  return true;
};

const run = (command: string, args: string[], cwd: string, env: NodeJS.ProcessEnv): Promise<void> =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`${command} ${args.join(" ")} exited with code ${code ?? "unknown"}.`));
    });
  });

export const buildDemo = async (root: string = process.cwd()): Promise<string> => {
  const output = join(root, "tmp", "demo-build");
  const key = (await readFile(join(root, "demo", "key.txt"), "utf8")).trim();
  if (!key) {
    throw new Error("demo/key.txt is empty.");
  }

  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const source = join(root, entry.name);
    if (!shouldCopyDemoPath(root, source)) {
      continue;
    }
    await cp(source, join(output, entry.name), {
      recursive: true,
      filter: (nested) => shouldCopyDemoPath(root, nested),
    });
  }
  await mkdir(join(output, "src", "assets", "audio"), { recursive: true });
  await symlink(join(root, "node_modules"), join(output, "node_modules"), "dir");

  const env = {
    ...process.env,
    CONTENT_DIR: "src/content/__fixtures__",
    CONTENT_KEY: key,
    INVITE_BASE_URL: process.env.INVITE_BASE_URL ?? "http://localhost:4173/",
  };

  await run("npm", ["run", "content:encrypt"], output, env);
  await run("npm", ["run", "build"], output, env);

  return join(output, "dist");
};

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  try {
    const dist = await buildDemo();
    console.log(`Demo build: ${dist}`);
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : "Demo build failed."}`);
    process.exitCode = 1;
  }
}
