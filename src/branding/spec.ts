import type { BrandingMime, BrandingSlot } from "./types.ts";

export type BrandingFormat = "svg" | "png" | "jpeg";

export type BrandingCandidate = {
  file: string;
  format: BrandingFormat;
  mime: BrandingMime;
};

export type BrandingSlotSpec = {
  prefix: string;
  defaultFile: string;
  maxBytes: number;
  candidates: readonly BrandingCandidate[];
  output: Record<BrandingFormat, string>;
};

export const BRANDING_PUBLIC_DIR = "/generated/branding";
export const BRANDING_MANIFEST_FILE = "branding.manifest.json";

export const BRANDING_SPECS: Record<BrandingSlot, BrandingSlotSpec> = {
  favicon: {
    prefix: "icon",
    defaultFile: "icon.svg",
    maxBytes: 256 * 1024,
    candidates: [
      { file: "icon.svg", format: "svg", mime: "image/svg+xml" },
      { file: "icon.png", format: "png", mime: "image/png" },
    ],
    output: {
      svg: "favicon.svg",
      png: "favicon.png",
      jpeg: "favicon.jpg",
    },
  },
  appleTouchIcon: {
    prefix: "apple-touch-icon",
    defaultFile: "apple-touch-icon.png",
    maxBytes: 512 * 1024,
    candidates: [{ file: "apple-touch-icon.png", format: "png", mime: "image/png" }],
    output: {
      svg: "apple-touch-icon.svg",
      png: "apple-touch-icon.png",
      jpeg: "apple-touch-icon.jpg",
    },
  },
  socialImage: {
    prefix: "og",
    defaultFile: "og.png",
    maxBytes: 2 * 1024 * 1024,
    candidates: [
      { file: "og.png", format: "png", mime: "image/png" },
      { file: "og.jpg", format: "jpeg", mime: "image/jpeg" },
    ],
    output: {
      svg: "og.svg",
      png: "og.png",
      jpeg: "og.jpg",
    },
  },
};

export const BRANDING_SLOTS = Object.keys(BRANDING_SPECS) as BrandingSlot[];

export function candidateFor(slot: BrandingSlot, file: string): BrandingCandidate | undefined {
  return BRANDING_SPECS[slot].candidates.find((candidate) => candidate.file === file);
}

export function extensionOf(file: string): string {
  const index = file.lastIndexOf(".");
  return index === -1 ? "" : file.slice(index);
}
