import { BRANDING_SPECS, type BrandingFormat, candidateFor, extensionOf } from "./spec";
import type { BrandingMime, BrandingSlot } from "./types";

export type ImageDimensions = { width: number; height: number };

export type BrandingAssetValidation =
  | {
      ok: true;
      format: BrandingFormat;
      mime: BrandingMime;
      dimensions?: ImageDimensions;
    }
  | { ok: false; reasons: string[] };

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

const isSofMarker = (marker: number): boolean =>
  marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;

const readUint16 = (bytes: Uint8Array, offset: number): number => {
  const high = bytes[offset];
  const low = bytes[offset + 1];
  return high === undefined || low === undefined ? 0 : (high << 8) | low;
};

const readUint32 = (bytes: Uint8Array, offset: number): number => {
  const a = bytes[offset];
  const b = bytes[offset + 1];
  const c = bytes[offset + 2];
  const d = bytes[offset + 3];
  return a === undefined || b === undefined || c === undefined || d === undefined
    ? 0
    : ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;
};

export function parsePngDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 24) {
    return null;
  }
  for (let index = 0; index < PNG_SIGNATURE.length; index += 1) {
    if (bytes[index] !== PNG_SIGNATURE[index]) {
      return null;
    }
  }
  if (readUint32(bytes, 8) !== 13 || String.fromCharCode(...bytes.slice(12, 16)) !== "IHDR") {
    return null;
  }

  const width = readUint32(bytes, 16);
  const height = readUint32(bytes, 20);
  return width > 0 && height > 0 ? { width, height } : null;
}

export function parseJpegDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return null;
  }

  let offset = 2;
  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }

    let marker = bytes[offset + 1];
    offset += 2;
    while (marker === 0xff && offset < bytes.length) {
      marker = bytes[offset];
      offset += 1;
    }
    if (marker === undefined) {
      return null;
    }
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01) {
      continue;
    }
    if (marker >= 0xd0 && marker <= 0xd7) {
      continue;
    }
    if (offset + 2 > bytes.length) {
      return null;
    }

    const length = readUint16(bytes, offset);
    if (length < 2 || offset + length > bytes.length) {
      return null;
    }

    if (isSofMarker(marker)) {
      if (length < 7) {
        return null;
      }
      const height = readUint16(bytes, offset + 3);
      const width = readUint16(bytes, offset + 5);
      return width > 0 && height > 0 ? { width, height } : null;
    }

    offset += length;
  }

  return null;
}

export function parseSvgViewBox(bytes: Uint8Array): ImageDimensions | null {
  const source = new TextDecoder().decode(bytes).trim();
  if (!/<svg\b/i.test(source)) {
    return null;
  }

  const match = /\bviewBox\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(source);
  const raw = match?.[1] ?? match?.[2];
  if (!raw) {
    return null;
  }

  const parts = raw
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) {
    return null;
  }

  const width = parts[2];
  const height = parts[3];
  if (width === undefined || height === undefined || width <= 0 || width !== height) {
    return null;
  }

  return { width, height };
}

const dimensionLabel = (dimensions: ImageDimensions): string =>
  `${dimensions.width}×${dimensions.height}`;

export function validateBrandingAsset(
  slot: BrandingSlot,
  file: string,
  bytes: Uint8Array,
): BrandingAssetValidation {
  const candidate = candidateFor(slot, file);
  if (!candidate) {
    return {
      ok: false,
      reasons: [`Unsupported file extension "${extensionOf(file) || "(none)"}".`],
    };
  }

  if (bytes.length === 0) {
    return { ok: false, reasons: ["The file is empty."] };
  }

  if (bytes.length > BRANDING_SPECS[slot].maxBytes) {
    return { ok: false, reasons: ["The file is larger than the allowed size."] };
  }

  if (candidate.format === "svg") {
    const viewBox = parseSvgViewBox(bytes);
    if (!viewBox) {
      return { ok: false, reasons: ["The SVG must have a square viewBox."] };
    }
    return { ok: true, format: "svg", mime: candidate.mime, dimensions: viewBox };
  }

  if (candidate.format === "png") {
    const dimensions = parsePngDimensions(bytes);
    if (!dimensions) {
      return { ok: false, reasons: ["The file is not a valid PNG."] };
    }
    if (slot === "appleTouchIcon" && (dimensions.width !== 180 || dimensions.height !== 180)) {
      return {
        ok: false,
        reasons: [`The Apple touch icon must be 180×180 (got ${dimensionLabel(dimensions)}).`],
      };
    }
    if (slot === "favicon" && (dimensions.width !== dimensions.height || dimensions.width < 192)) {
      return {
        ok: false,
        reasons: [
          `The PNG favicon must be square and at least 192×192 (got ${dimensionLabel(dimensions)}).`,
        ],
      };
    }
    if (slot === "socialImage" && (dimensions.width !== 1200 || dimensions.height !== 630)) {
      return {
        ok: false,
        reasons: [`The social image must be 1200×630 (got ${dimensionLabel(dimensions)}).`],
      };
    }
    return { ok: true, format: "png", mime: candidate.mime, dimensions };
  }

  const dimensions = parseJpegDimensions(bytes);
  if (!dimensions) {
    return { ok: false, reasons: ["The file is not a valid JPEG."] };
  }
  if (slot === "socialImage" && (dimensions.width !== 1200 || dimensions.height !== 630)) {
    return {
      ok: false,
      reasons: [`The social image must be 1200×630 (got ${dimensionLabel(dimensions)}).`],
    };
  }
  return { ok: true, format: "jpeg", mime: candidate.mime, dimensions };
}
