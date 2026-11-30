import { describe, expect, it } from "vitest";
import {
  BRANDING_DESCRIPTION,
  BRANDING_ROBOTS,
  BRANDING_TITLE,
  buildBrandingHead,
  injectBrandingHead,
  normalizeBasePath,
} from "./metadata";
import type { BrandingManifest } from "./types";

const manifest: BrandingManifest = {
  version: 1,
  favicon: { path: "/generated/branding/favicon.svg", type: "image/svg+xml" },
  appleTouchIcon: { path: "/generated/branding/apple-touch-icon.png", type: "image/png" },
  socialImage: { path: "/generated/branding/og.jpg", type: "image/jpeg" },
};

const attrs = (tag: string, key: string, value: string): Record<string, string> | undefined =>
  buildBrandingHead(manifest).find((entry) => entry.tag === tag && entry.attrs[key] === value)
    ?.attrs;

describe("branding metadata", () => {
  it("emits the exact Spanish title and description", () => {
    const tags = buildBrandingHead(manifest);
    expect(tags[0]).toEqual({ tag: "title", attrs: {}, children: BRANDING_TITLE });
    expect(attrs("meta", "name", "description")?.content).toBe(BRANDING_DESCRIPTION);
  });

  it("emits privacy, theme, icon, and touch tags", () => {
    const tags = buildBrandingHead(manifest);
    expect(tags.find((tag) => tag.attrs.name === "robots")?.attrs.content).toBe(BRANDING_ROBOTS);
    expect(tags.find((tag) => tag.attrs.name === "theme-color")?.attrs.content).toBe("#0f0e0c");
    expect(tags.find((tag) => tag.attrs.rel === "icon")?.attrs).toEqual({
      rel: "icon",
      type: "image/svg+xml",
      href: "/generated/branding/favicon.svg",
    });
    expect(tags.find((tag) => tag.attrs.rel === "apple-touch-icon")?.attrs).toEqual({
      rel: "apple-touch-icon",
      sizes: "180x180",
      href: "/generated/branding/apple-touch-icon.png",
    });
  });

  it("emits OG and Twitter tags with relative image paths and dimensions", () => {
    const tags = buildBrandingHead(manifest);
    const ogImage = tags.find((tag) => tag.attrs.property === "og:image")?.attrs.content;
    const twitterImage = tags.find((tag) => tag.attrs.name === "twitter:image")?.attrs.content;

    expect(ogImage).toBe("/generated/branding/og.jpg");
    expect(twitterImage).toBe(ogImage);
    expect(ogImage?.startsWith("http")).toBe(false);
    expect(tags.find((tag) => tag.attrs.property === "og:image:width")?.attrs.content).toBe("1200");
    expect(tags.find((tag) => tag.attrs.property === "og:image:height")?.attrs.content).toBe("630");
    expect(tags.find((tag) => tag.attrs.property === "og:image:type")?.attrs.content).toBe(
      "image/jpeg",
    );
    expect(tags.find((tag) => tag.attrs.property === "og:image:alt")?.attrs.content).toBe(
      BRANDING_TITLE,
    );
    expect(tags.find((tag) => tag.attrs.name === "twitter:card")?.attrs.content).toBe(
      "summary_large_image",
    );
  });

  it("does not emit og:url or guest data", () => {
    const serialized = JSON.stringify(buildBrandingHead(manifest));
    expect(serialized).not.toContain("og:url");
    expect(serialized).not.toMatch(/Ana|Luis|2027|tally|field_|key/i);
  });

  it("normalizes base paths", () => {
    expect(normalizeBasePath()).toBe("/");
    expect(normalizeBasePath("")).toBe("/");
    expect(normalizeBasePath("repo")).toBe("/repo/");
    expect(normalizeBasePath("/repo")).toBe("/repo/");
    expect(normalizeBasePath("/repo/")).toBe("/repo/");
  });

  it("prefixes relative assets with the base path", () => {
    const tags = buildBrandingHead(manifest, { basePath: "/repo/" });
    expect(tags.find((tag) => tag.attrs.rel === "icon")?.attrs.href).toBe(
      "/repo/generated/branding/favicon.svg",
    );
    expect(tags.find((tag) => tag.attrs.property === "og:image")?.attrs.content).toBe(
      "/repo/generated/branding/og.jpg",
    );
    expect(tags.find((tag) => tag.attrs.rel === "canonical")).toBeUndefined();
    expect(tags.find((tag) => tag.attrs.property === "og:url")).toBeUndefined();
  });

  it("emits absolute canonical and image URLs when SITE_URL is set", () => {
    const tags = buildBrandingHead(manifest, {
      basePath: "/repo/",
      siteUrl: "https://example.test",
    });

    expect(tags.find((tag) => tag.attrs.rel === "canonical")?.attrs.href).toBe(
      "https://example.test/repo/",
    );
    expect(tags.find((tag) => tag.attrs.property === "og:url")?.attrs.content).toBe(
      "https://example.test/repo/",
    );
    expect(tags.find((tag) => tag.attrs.property === "og:image")?.attrs.content).toBe(
      "https://example.test/repo/generated/branding/og.jpg",
    );
    expect(tags.find((tag) => tag.attrs.name === "twitter:image")?.attrs.content).toBe(
      "https://example.test/repo/generated/branding/og.jpg",
    );
  });

  it("rejects an invalid SITE_URL", () => {
    expect(() => buildBrandingHead(manifest, { siteUrl: "not a url" })).toThrow(
      "SITE_URL must be an absolute URL.",
    );
  });

  it("injects the head without disturbing the charset", () => {
    const html =
      '<!doctype html><html lang="es"><head><meta charset="UTF-8"></head><body></body></html>';
    const injected = injectBrandingHead(html, manifest);

    expect(injected).toContain("<title>Invitación de boda</title>");
    expect(injected.indexOf('<meta charset="UTF-8">')).toBeLessThan(injected.indexOf("<title>"));
    expect(injected.match(/<title>/g)).toHaveLength(1);
    expect(injected).toContain('property="og:image" content="/generated/branding/og.jpg"');
  });
});
