import type { BrandingManifest, BrandingTag } from "./types.ts";

export const BRANDING_TITLE = "Invitación de boda";
export const BRANDING_DESCRIPTION = "Invitación privada de boda.";
export const BRANDING_ROBOTS = "noindex, nofollow, noarchive, nosnippet";
export const BRANDING_THEME_COLOR = "#0f0e0c";

export type BrandingHeadOptions = {
  basePath?: string;
  siteUrl?: string;
};

const meta = (key: "name" | "property", value: string, content: string): BrandingTag => ({
  tag: "meta",
  attrs: { [key]: value, content },
});

export const normalizeBasePath = (value?: string): string => {
  const raw = value?.trim() || "/";
  const withLeading = raw.startsWith("/") ? raw : `/${raw}`;
  return withLeading.endsWith("/") ? withLeading : `${withLeading}/`;
};

const parseSiteUrl = (value?: string): URL | undefined => {
  const raw = value?.trim();
  if (!raw) {
    return undefined;
  }
  try {
    return new URL(raw);
  } catch {
    throw new Error("SITE_URL must be an absolute URL.");
  }
};

const publicBaseUrl = (siteUrl: URL | undefined, basePath: string): string | undefined =>
  siteUrl ? new URL(basePath, siteUrl).toString() : undefined;

const assetUrl = (path: string, basePath: string, publicBase: string | undefined): string => {
  const relative = path.replace(/^\/+/, "");
  return publicBase ? new URL(relative, publicBase).toString() : `${basePath}${relative}`;
};

export function buildBrandingHead(
  manifest: BrandingManifest,
  options: BrandingHeadOptions = {},
): BrandingTag[] {
  const basePath = normalizeBasePath(options.basePath);
  const siteUrl = parseSiteUrl(options.siteUrl);
  const publicBase = publicBaseUrl(siteUrl, basePath);
  const asset = (path: string): string => assetUrl(path, basePath, publicBase);
  const canonical: BrandingTag[] = publicBase
    ? [{ tag: "link", attrs: { rel: "canonical", href: publicBase } }]
    : [];
  const ogUrl: BrandingTag[] = publicBase ? [meta("property", "og:url", publicBase)] : [];

  return [
    { tag: "title", attrs: {}, children: BRANDING_TITLE },
    meta("name", "description", BRANDING_DESCRIPTION),
    meta("name", "robots", BRANDING_ROBOTS),
    meta("name", "theme-color", BRANDING_THEME_COLOR),
    {
      tag: "link",
      attrs: { rel: "icon", type: manifest.favicon.type, href: asset(manifest.favicon.path) },
    },
    {
      tag: "link",
      attrs: {
        rel: "apple-touch-icon",
        sizes: "180x180",
        href: asset(manifest.appleTouchIcon.path),
      },
    },
    ...canonical,
    meta("property", "og:type", "website"),
    meta("property", "og:site_name", BRANDING_TITLE),
    meta("property", "og:title", BRANDING_TITLE),
    meta("property", "og:description", BRANDING_DESCRIPTION),
    meta("property", "og:locale", "es_ES"),
    ...ogUrl,
    meta("property", "og:image", asset(manifest.socialImage.path)),
    meta("property", "og:image:width", "1200"),
    meta("property", "og:image:height", "630"),
    meta("property", "og:image:alt", BRANDING_TITLE),
    meta("property", "og:image:type", manifest.socialImage.type),
    meta("name", "twitter:card", "summary_large_image"),
    meta("name", "twitter:title", BRANDING_TITLE),
    meta("name", "twitter:description", BRANDING_DESCRIPTION),
    meta("name", "twitter:image", asset(manifest.socialImage.path)),
  ];
}

const escapeAttribute = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

const escapeText = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const renderTag = (tag: BrandingTag): string => {
  if (tag.tag === "title") {
    return `<title>${escapeText(tag.children ?? "")}</title>`;
  }
  const attrs = Object.entries(tag.attrs)
    .map(([key, value]) => ` ${key}="${escapeAttribute(value)}"`)
    .join("");
  return `<${tag.tag}${attrs}>`;
};

export function renderBrandingHead(
  manifest: BrandingManifest,
  options: BrandingHeadOptions = {},
): string {
  return buildBrandingHead(manifest, options).map(renderTag).join("\n    ");
}

export function injectBrandingHead(
  html: string,
  manifest: BrandingManifest,
  options: BrandingHeadOptions = {},
): string {
  if (!html.includes("</head>")) {
    throw new Error("The HTML document has no closing head tag.");
  }
  return html.replace(/\s*<\/head>/, `\n    ${renderBrandingHead(manifest, options)}\n  </head>`);
}
