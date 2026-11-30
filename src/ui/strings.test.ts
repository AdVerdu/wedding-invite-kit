import { describe, expect, it } from "vitest";
import { formatUiString, getUiStrings, UI_STRINGS } from "./strings";

describe("UI strings", () => {
  it("provides both supported languages", () => {
    expect(getUiStrings("es")).toBe(UI_STRINGS.es);
    expect(getUiStrings("en")).toBe(UI_STRINGS.en);
  });

  it("provides every required key in both languages", () => {
    const keys = Object.keys(UI_STRINGS.es).sort();

    expect(Object.keys(UI_STRINGS.en).sort()).toEqual(keys);
    for (const language of ["es", "en"] as const) {
      for (const key of keys) {
        expect(UI_STRINGS[language][key as keyof typeof UI_STRINGS.es]).toBeTruthy();
      }
    }
  });

  it("keeps the agreed welcome copy", () => {
    expect(UI_STRINGS.es.sceneLoading).toBe("Mejor experiencia en camino…");
    expect(UI_STRINGS.es.sceneReady).toBe("Experiencia lista");
    expect(UI_STRINGS.es.sceneFallback).toBe("Fondo clásico");
    expect(UI_STRINGS.en.enter).toBe("Enter");
    expect(UI_STRINGS.es.audioMute).toBe("Silenciar música");
    expect(UI_STRINGS.es.audioUnmute).toBe("Activar música");
    expect(UI_STRINGS.en.audioMute).toBe("Mute music");
    expect(UI_STRINGS.en.audioUnmute).toBe("Unmute music");
  });

  it("keeps the approved RSVP copy and emoji", () => {
    expect(UI_STRINGS.es.rsvpHappyNamed).toBe("¡Qué alegría, {name}! Nos vemos en la boda. 🥂");
    expect(UI_STRINGS.es.rsvpHappyGeneric).toBe("¡Qué alegría! Nos vemos en la boda. 🥂");
    expect(UI_STRINGS.es.rsvpDeclinedNamed).toBe(
      "Te echaremos de menos, {name}. Gracias por avisarnos. 🤍",
    );
    expect(UI_STRINGS.en.rsvpHappyNamed).toBe("We’re so happy, {name}! See you at the wedding. 🥂");
    expect(UI_STRINGS.en.rsvpHappyGeneric).toBe("We’re so happy! See you at the wedding. 🥂");
    expect(UI_STRINGS.en.rsvpDeclinedNamed).toBe(
      "We’ll miss you, {name}. Thank you for letting us know. 🤍",
    );
  });

  it("includes six legal points without external links", () => {
    for (const language of ["es", "en"] as const) {
      const points = UI_STRINGS[language].legalPoints;
      expect(points).toHaveLength(6);
      expect(points.join(" ")).not.toMatch(/https?:\/\//);
    }
  });

  it("formats named placeholders and leaves unknown ones intact", () => {
    expect(formatUiString("Hola, {name}", { name: "Alex" })).toBe("Hola, Alex");
    expect(formatUiString("Hola, {name}", {})).toBe("Hola, {name}");
    expect(formatUiString("{a} y {b}", { a: "1", b: "2" })).toBe("1 y 2");
  });
});
