export const BRANDING_MANIFEST_VERSION = 1;

export type BrandingSlot = "favicon" | "appleTouchIcon" | "socialImage";

export type BrandingMime = "image/svg+xml" | "image/png" | "image/jpeg";

export type BrandingAsset = {
  path: string;
  type: BrandingMime;
};

export type BrandingManifest = {
  version: typeof BRANDING_MANIFEST_VERSION;
  favicon: BrandingAsset;
  appleTouchIcon: BrandingAsset;
  socialImage: BrandingAsset;
};

export type BrandingTag = {
  tag: string;
  attrs: Record<string, string>;
  children?: string;
  injectTo?: "head";
};
