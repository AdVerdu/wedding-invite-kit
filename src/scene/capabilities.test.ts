import { describe, expect, it } from "vitest";
import {
  detectWebgl,
  getSceneCapabilities,
  isSaveDataEnabled,
  resolvePixelRatio,
} from "./capabilities";

describe("scene capabilities", () => {
  it("detects WebGL2 or WebGL support", () => {
    expect(
      detectWebgl(() => ({
        getContext: (contextId) => (contextId === "webgl2" ? {} : null),
      })),
    ).toBe(true);

    expect(
      detectWebgl(() => ({
        getContext: (contextId) => (contextId === "webgl" ? {} : null),
      })),
    ).toBe(true);
  });

  it("reports no WebGL when contexts fail or the canvas throws", () => {
    expect(detectWebgl(() => ({ getContext: () => null }))).toBe(false);
    expect(
      detectWebgl(() => {
        throw new Error("canvas unavailable");
      }),
    ).toBe(false);
  });

  it("reads the saveData hint", () => {
    expect(isSaveDataEnabled({ connection: { saveData: true } })).toBe(true);
    expect(isSaveDataEnabled({ connection: { saveData: false } })).toBe(false);
    expect(isSaveDataEnabled({})).toBe(false);
    expect(isSaveDataEnabled(undefined)).toBe(false);
  });

  it("allows 3D only with WebGL and without saveData", () => {
    expect(
      getSceneCapabilities({
        webgl: true,
        saveData: false,
        deviceMemory: 8,
        hardwareConcurrency: 8,
      }),
    ).toEqual({
      webgl: true,
      saveData: false,
      canRender3d: true,
      quality: "high",
      pixelRatioCap: 1.5,
      renderScale: 1,
    });
    expect(getSceneCapabilities({ webgl: true, saveData: true }).canRender3d).toBe(false);
    expect(getSceneCapabilities({ webgl: false, saveData: false }).canRender3d).toBe(false);
  });

  it("drops to low quality on very small memory or core counts", () => {
    expect(
      getSceneCapabilities({
        webgl: true,
        saveData: false,
        deviceMemory: 2,
        hardwareConcurrency: 8,
      }),
    ).toMatchObject({
      quality: "low",
      canRender3d: true,
      pixelRatioCap: 1,
      renderScale: 0.85,
    });
    expect(
      getSceneCapabilities({
        webgl: true,
        saveData: false,
        deviceMemory: 8,
        hardwareConcurrency: 2,
      }).quality,
    ).toBe("low");
  });

  it("uses the fallback tier when 3D is unavailable", () => {
    expect(getSceneCapabilities({ webgl: true, saveData: true })).toMatchObject({
      quality: "fallback",
      canRender3d: false,
      pixelRatioCap: 1,
      renderScale: 1,
    });
    expect(getSceneCapabilities({ webgl: false, saveData: false }).quality).toBe("fallback");
  });

  it("clamps the effective pixel ratio", () => {
    expect(resolvePixelRatio(3, 2, 1)).toBe(2);
    expect(resolvePixelRatio(2, 2, 0.85)).toBe(1.7);
    expect(resolvePixelRatio(0, 2, 1)).toBe(1);
    expect(resolvePixelRatio(3, 0, 1)).toBe(1);
    expect(resolvePixelRatio(2, 2, 2)).toBe(2);
    expect(resolvePixelRatio(Number.NaN, 2, Number.NaN)).toBe(1);
  });
});
