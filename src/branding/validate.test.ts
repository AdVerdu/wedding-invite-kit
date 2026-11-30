import { describe, expect, it } from "vitest";
import {
  parseJpegDimensions,
  parsePngDimensions,
  parseSvgViewBox,
  validateBrandingAsset,
} from "./validate";

const png = (width: number, height: number, padding = 0): Uint8Array => {
  const bytes = Buffer.alloc(24 + padding);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write("IHDR", 12, "ascii");
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
};

const jpeg = (width: number, height: number): Uint8Array =>
  Uint8Array.from([
    0xff,
    0xd8,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    0x03,
    0x01,
    0x22,
    0x00,
    0x02,
    0x11,
    0x01,
    0x03,
    0x11,
    0x01,
    0xff,
    0xd9,
  ]);

const svg = (viewBox: string): Uint8Array =>
  new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"></svg>`);

describe("branding image validation", () => {
  it("accepts a square SVG favicon", () => {
    expect(validateBrandingAsset("favicon", "icon.svg", svg("0 0 64 64"))).toEqual({
      ok: true,
      format: "svg",
      mime: "image/svg+xml",
      dimensions: { width: 64, height: 64 },
    });
  });

  it("rejects SVG without a square viewBox", () => {
    expect(validateBrandingAsset("favicon", "icon.svg", svg("0 0 64 32")).ok).toBe(false);
    expect(validateBrandingAsset("favicon", "icon.svg", svg("0 0 64")).ok).toBe(false);
    expect(validateBrandingAsset("favicon", "icon.svg", new TextEncoder().encode("nope")).ok).toBe(
      false,
    );
  });

  it("accepts square PNG favicons of at least 192px", () => {
    expect(validateBrandingAsset("favicon", "icon.png", png(192, 192))).toEqual({
      ok: true,
      format: "png",
      mime: "image/png",
      dimensions: { width: 192, height: 192 },
    });
  });

  it("rejects non-square or too-small PNG favicons", () => {
    expect(validateBrandingAsset("favicon", "icon.png", png(192, 193)).ok).toBe(false);
    expect(validateBrandingAsset("favicon", "icon.png", png(191, 191)).ok).toBe(false);
  });

  it("accepts exactly 180×180 Apple touch icons", () => {
    expect(validateBrandingAsset("appleTouchIcon", "apple-touch-icon.png", png(180, 180))).toEqual({
      ok: true,
      format: "png",
      mime: "image/png",
      dimensions: { width: 180, height: 180 },
    });
  });

  it("rejects wrong Apple touch dimensions and formats", () => {
    expect(validateBrandingAsset("appleTouchIcon", "apple-touch-icon.png", png(181, 180)).ok).toBe(
      false,
    );
    expect(validateBrandingAsset("appleTouchIcon", "apple-touch-icon.png", jpeg(180, 180)).ok).toBe(
      false,
    );
  });

  it("accepts 1200×630 PNG and JPEG social images", () => {
    expect(validateBrandingAsset("socialImage", "og.png", png(1200, 630))).toEqual({
      ok: true,
      format: "png",
      mime: "image/png",
      dimensions: { width: 1200, height: 630 },
    });
    expect(validateBrandingAsset("socialImage", "og.jpg", jpeg(1200, 630))).toEqual({
      ok: true,
      format: "jpeg",
      mime: "image/jpeg",
      dimensions: { width: 1200, height: 630 },
    });
  });

  it("rejects wrong social dimensions and invalid signatures", () => {
    expect(validateBrandingAsset("socialImage", "og.png", png(1200, 628)).ok).toBe(false);
    expect(validateBrandingAsset("socialImage", "og.jpg", jpeg(1200, 628)).ok).toBe(false);
    expect(validateBrandingAsset("socialImage", "og.png", jpeg(1200, 630)).ok).toBe(false);
  });

  it("rejects unsupported extensions and oversized files", () => {
    expect(validateBrandingAsset("favicon", "icon.gif", png(192, 192)).ok).toBe(false);
    expect(validateBrandingAsset("favicon", "icon.png", new Uint8Array(256 * 1024 + 1)).ok).toBe(
      false,
    );
    expect(
      validateBrandingAsset("socialImage", "og.png", new Uint8Array(2 * 1024 * 1024 + 1)).ok,
    ).toBe(false);
  });

  it("parses image headers", () => {
    expect(parsePngDimensions(png(12, 34))).toEqual({ width: 12, height: 34 });
    expect(parseJpegDimensions(jpeg(56, 78))).toEqual({ width: 56, height: 78 });
    expect(parseSvgViewBox(svg("0 0 20 20"))).toEqual({ width: 20, height: 20 });
    expect(parsePngDimensions(Uint8Array.from([1, 2, 3]))).toBeNull();
  });
});
