/// <reference types="node" />
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { loadEnv, type Plugin } from "vite";
import solid from "vite-plugin-solid";
import { defineConfig } from "vitest/config";
import { parseBrandingManifest } from "./src/branding/manifest.ts";
import { injectBrandingHead, normalizeBasePath } from "./src/branding/metadata.ts";
import { BRANDING_MANIFEST_FILE } from "./src/branding/spec.ts";

type BrandingPluginOptions = {
  basePath: string;
  siteUrl?: string;
};

const brandingPlugin = (options: BrandingPluginOptions): Plugin => ({
  name: "wedding-branding",
  async transformIndexHtml(html) {
    const file = join(process.cwd(), "public", "generated", "branding", BRANDING_MANIFEST_FILE);
    let source: string;
    try {
      source = await readFile(file, "utf8");
    } catch {
      throw new Error(
        "Branding manifest not found. Run `npm run branding:prepare` before starting Vite.",
      );
    }

    let value: unknown;
    try {
      value = JSON.parse(source) as unknown;
    } catch {
      throw new Error("Branding manifest is not valid JSON.");
    }

    const parsed = parseBrandingManifest(value);
    if (!parsed.ok) {
      throw new Error(`Branding manifest is invalid: ${parsed.errors.join(" ")}`);
    }

    return injectBrandingHead(html, parsed.value, options);
  },
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const basePath = normalizeBasePath(process.env.BASE_PATH ?? env.BASE_PATH);
  const siteUrl = process.env.SITE_URL ?? env.SITE_URL;

  return {
    base: basePath,
    plugins: [solid(), brandingPlugin({ basePath, siteUrl })],
    server: {
      host: "0.0.0.0",
      port: 5173,
      strictPort: true,
      watch: {
        ignored: ["**/tmp/**"],
      },
    },
    preview: {
      host: "0.0.0.0",
      port: 4173,
      strictPort: true,
    },
    test: {
      environment: "jsdom",
      include: ["src/**/*.test.{ts,tsx}", "tools/**/*.test.ts"],
    },
  };
});
