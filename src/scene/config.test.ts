import { describe, expect, it } from "vitest";
import { DEFAULT_SCENE_CONFIG, parseSceneConfig } from "./config";

describe("parseSceneConfig", () => {
  it("returns defaults for missing, null, or non-object values", () => {
    expect(parseSceneConfig(undefined)).toEqual(DEFAULT_SCENE_CONFIG);
    expect(parseSceneConfig(null)).toEqual(DEFAULT_SCENE_CONFIG);
    expect(parseSceneConfig([])).toEqual(DEFAULT_SCENE_CONFIG);
    expect(parseSceneConfig("scene")).toEqual(DEFAULT_SCENE_CONFIG);
  });

  it("keeps defaults for omitted fields while applying valid overrides", () => {
    const config = parseSceneConfig({
      version: 1,
      splat: {
        position: [1, 2, 3],
        scale: 2.5,
      },
      camera: {
        target: [4, 5, 6],
      },
      motion: {
        yaw: 0.5,
      },
      scroll: {
        distance: 2,
        direction: [0, -1, 0],
      },
    });

    expect(config).toEqual({
      version: 1,
      splat: {
        position: [1, 2, 3],
        rotation: DEFAULT_SCENE_CONFIG.splat.rotation,
        scale: 2.5,
      },
      camera: {
        position: DEFAULT_SCENE_CONFIG.camera.position,
        target: [4, 5, 6],
      },
      motion: {
        yaw: 0.5,
        pitch: DEFAULT_SCENE_CONFIG.motion.pitch,
        landscapeYaw: 0.5,
        landscapePitch: DEFAULT_SCENE_CONFIG.motion.pitch,
      },
      scroll: {
        distance: 2,
        direction: [0, -1, 0],
      },
    });
  });

  it("falls back per field for invalid values", () => {
    const config = parseSceneConfig({
      version: 1,
      splat: {
        position: [1, 2],
        rotation: [0, 0, 0, Number.NaN],
        scale: -1,
      },
      camera: {
        position: ["0", 1, 2],
      },
      motion: {
        yaw: Number.POSITIVE_INFINITY,
        pitch: -0.1,
      },
      scroll: {
        distance: -1,
      },
    });

    expect(config).toEqual(DEFAULT_SCENE_CONFIG);
  });

  it("accepts landscape motion limits and falls back to portrait values", () => {
    expect(
      parseSceneConfig({
        motion: {
          yaw: 0.18,
          pitch: 0.08,
          landscapeYaw: 0.1,
          landscapePitch: 0.06,
        },
      }).motion,
    ).toEqual({ yaw: 0.18, pitch: 0.08, landscapeYaw: 0.1, landscapePitch: 0.06 });

    expect(parseSceneConfig({ motion: { yaw: 0.18, pitch: 0.08 } }).motion).toEqual({
      yaw: 0.18,
      pitch: 0.08,
      landscapeYaw: 0.18,
      landscapePitch: 0.08,
    });

    expect(
      parseSceneConfig({
        motion: { yaw: 0.18, pitch: 0.08, landscapeYaw: -1, landscapePitch: Number.NaN },
      }).motion,
    ).toEqual({ yaw: 0.18, pitch: 0.08, landscapeYaw: 0.18, landscapePitch: 0.08 });
  });

  it("accepts a non-negative scroll distance", () => {
    expect(parseSceneConfig({ scroll: { distance: 2 } }).scroll).toEqual({
      distance: 2,
      direction: null,
    });
  });

  it("accepts a valid scroll direction and rejects invalid ones", () => {
    expect(parseSceneConfig({ scroll: { direction: [0, -1, 0] } }).scroll.direction).toEqual([
      0, -1, 0,
    ]);
    expect(parseSceneConfig({ scroll: { direction: [0, "x", 0] } }).scroll.direction).toBeNull();
    expect(parseSceneConfig({ scroll: { direction: [0, 1] } }).scroll.direction).toBeNull();
  });

  it("rejects unknown config versions", () => {
    expect(
      parseSceneConfig({
        version: 2,
        splat: { scale: 3 },
      }),
    ).toEqual(DEFAULT_SCENE_CONFIG);
  });
});
