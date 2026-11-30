import { BRANDING_PUBLIC_DIR, BRANDING_SLOTS } from "./spec.ts";
import {
  BRANDING_MANIFEST_VERSION,
  type BrandingAsset,
  type BrandingManifest,
  type BrandingMime,
  type BrandingSlot,
} from "./types.ts";

export type BrandingManifestResult =
  | { ok: true; value: BrandingManifest }
  | { ok: false; errors: string[] };

const MIMES: readonly BrandingMime[] = ["image/svg+xml", "image/png", "image/jpeg"];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const parseAsset = (slot: BrandingSlot, value: unknown, errors: string[]): BrandingAsset | null => {
  if (!isRecord(value)) {
    errors.push(`"${slot}" must be an object.`);
    return null;
  }

  const path = value.path;
  const type = value.type;
  if (typeof path !== "string") {
    errors.push(`"${slot}.path" must be a string.`);
  } else if (
    !path.startsWith(`${BRANDING_PUBLIC_DIR}/`) ||
    path.includes("..") ||
    path.includes("\\") ||
    path.includes("//") ||
    path.includes("?") ||
    path.includes("#")
  ) {
    errors.push(`"${slot}.path" must be a safe public branding path.`);
  }

  if (typeof type !== "string" || !MIMES.includes(type as BrandingMime)) {
    errors.push(`"${slot}.type" must be a supported image MIME type.`);
  } else if (
    (slot === "favicon" && type !== "image/svg+xml" && type !== "image/png") ||
    (slot === "appleTouchIcon" && type !== "image/png") ||
    (slot === "socialImage" && type !== "image/png" && type !== "image/jpeg")
  ) {
    errors.push(`"${slot}.type" is not valid for that slot.`);
  }

  return typeof path === "string" && typeof type === "string"
    ? { path, type: type as BrandingMime }
    : null;
};

export function parseBrandingManifest(value: unknown): BrandingManifestResult {
  if (!isRecord(value)) {
    return { ok: false, errors: ["The branding manifest must be a JSON object."] };
  }

  const errors: string[] = [];
  const allowedKeys = new Set(["version", ...BRANDING_SLOTS]);
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) {
      errors.push(`Unknown key "${key}".`);
    }
  }

  if (value.version !== BRANDING_MANIFEST_VERSION) {
    errors.push(`"version" must be ${BRANDING_MANIFEST_VERSION}.`);
  }

  const favicon = parseAsset("favicon", value.favicon, errors);
  const appleTouchIcon = parseAsset("appleTouchIcon", value.appleTouchIcon, errors);
  const socialImage = parseAsset("socialImage", value.socialImage, errors);

  if (errors.length > 0 || !favicon || !appleTouchIcon || !socialImage) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      version: BRANDING_MANIFEST_VERSION,
      favicon,
      appleTouchIcon,
      socialImage,
    },
  };
}
