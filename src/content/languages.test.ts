import { describe, expect, it } from "vitest";
import {
  contentFileName,
  DEFAULT_LANGUAGE,
  normalizeLanguage,
  SUPPORTED_LANGUAGES,
} from "./languages";

describe("languages", () => {
  it("exposes Spanish as the default", () => {
    expect(DEFAULT_LANGUAGE).toBe("es");
    expect(SUPPORTED_LANGUAGES).toEqual(["es", "en"]);
  });

  it("normalizes supported languages", () => {
    expect(normalizeLanguage("es")).toBe("es");
    expect(normalizeLanguage("en")).toBe("en");
    expect(normalizeLanguage(" EN ")).toBe("en");
  });

  it("falls back to Spanish for missing or unknown languages", () => {
    expect(normalizeLanguage(undefined)).toBe("es");
    expect(normalizeLanguage(null)).toBe("es");
    expect(normalizeLanguage("")).toBe("es");
    expect(normalizeLanguage("fr")).toBe("es");
  });

  it("builds the content filename per language", () => {
    expect(contentFileName("es")).toBe("content.es.yaml");
    expect(contentFileName("en")).toBe("content.en.yaml");
  });
});
