import { describe, expect, it } from "vitest";
import { resolveSceneAssets, SCENE_ASSET_PATHS } from "./assets";

describe("resolveSceneAssets", () => {
  it("returns an empty result when no optional assets exist", () => {
    expect(resolveSceneAssets({ urls: {}, configs: {} })).toEqual({});
  });

  it("resolves the splat, image, and config when present", () => {
    expect(
      resolveSceneAssets({
        urls: {
          [SCENE_ASSET_PATHS.splat]: "/assets/welcome.splat",
          [SCENE_ASSET_PATHS.image]: "/assets/welcome-2d.webp",
        },
        configs: {
          [SCENE_ASSET_PATHS.config]: { version: 1 },
        },
      }),
    ).toEqual({
      splat: "/assets/welcome.splat",
      image: "/assets/welcome-2d.webp",
      config: { version: 1 },
    });
  });

  it("omits empty URLs and does not require a config", () => {
    expect(
      resolveSceneAssets({
        urls: {
          [SCENE_ASSET_PATHS.splat]: "",
          [SCENE_ASSET_PATHS.image]: "/assets/welcome-2d.webp",
        },
        configs: {},
      }),
    ).toEqual({
      image: "/assets/welcome-2d.webp",
    });
  });
});
