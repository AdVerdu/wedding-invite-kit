import { describe, expect, it } from "vitest";
import { parseBrandingManifest } from "./manifest";

const valid = {
  version: 1,
  favicon: { path: "/generated/branding/favicon.svg", type: "image/svg+xml" },
  appleTouchIcon: { path: "/generated/branding/apple-touch-icon.png", type: "image/png" },
  socialImage: { path: "/generated/branding/og.png", type: "image/png" },
};

describe("branding manifest", () => {
  it("parses a valid manifest", () => {
    expect(parseBrandingManifest(valid)).toEqual({ ok: true, value: valid });
  });

  it("rejects unknown keys, versions, and missing slots", () => {
    expect(parseBrandingManifest({ ...valid, title: "PII" }).ok).toBe(false);
    expect(parseBrandingManifest({ ...valid, version: 2 }).ok).toBe(false);
    expect(parseBrandingManifest({ version: 1 }).ok).toBe(false);
  });

  it("rejects unsafe paths and slot-incompatible MIME types", () => {
    expect(
      parseBrandingManifest({
        ...valid,
        favicon: { path: "/generated/branding/../config/key.txt", type: "image/svg+xml" },
      }).ok,
    ).toBe(false);
    expect(
      parseBrandingManifest({
        ...valid,
        favicon: { path: "/generated/branding/favicon.jpg", type: "image/jpeg" },
      }).ok,
    ).toBe(false);
    expect(
      parseBrandingManifest({
        ...valid,
        socialImage: { path: "/generated/branding/og.svg", type: "image/svg+xml" },
      }).ok,
    ).toBe(false);
  });
});
