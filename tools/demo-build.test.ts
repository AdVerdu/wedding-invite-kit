// @vitest-environment node
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { shouldCopyDemoPath } from "./demo-build";

const root = process.cwd();

const allowed = (path: string): boolean => shouldCopyDemoPath(root, join(root, path));

describe("demo build filter", () => {
  it("keeps generic sources and the demo key", () => {
    expect(allowed("src/App.tsx")).toBe(true);
    expect(allowed("src/content/__fixtures__/content.es.yaml")).toBe(true);
    expect(allowed("src/assets/scene/.gitkeep")).toBe(true);
    expect(allowed("demo/key.txt")).toBe(true);
  });

  it("excludes private and generated paths", () => {
    expect(allowed("config/key.txt")).toBe(false);
    expect(allowed("private/key.txt")).toBe(false);
    expect(allowed("private/content/content.es.yaml")).toBe(false);
    expect(allowed("public/generated/content.es.enc")).toBe(false);
    expect(allowed("OKF/06-next.md")).toBe(false);
    expect(allowed("tmp/demo-build")).toBe(false);
    expect(allowed("dist/index.html")).toBe(false);
    expect(allowed("AGENTS.md")).toBe(false);
    expect(allowed("node_modules")).toBe(false);
  });

  it("excludes private audio and scene assets", () => {
    expect(allowed("src/assets/audio/ambient-01.mp3")).toBe(false);
    expect(allowed("src/assets/audio/SOURCES.md")).toBe(false);
    expect(allowed("src/assets/scene/welcome.splat")).toBe(false);
    expect(allowed("src/assets/scene/welcome-2d.webp")).toBe(false);
    expect(allowed("src/assets/scene/scene.json")).toBe(false);
    expect(allowed("src/assets/scene/ATTRIBUTION.txt")).toBe(false);
    expect(allowed("src/assets/scene/unused-photo.webp")).toBe(false);
  });
});
