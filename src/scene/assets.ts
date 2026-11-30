export const SCENE_ASSET_PATHS = {
  splat: "../assets/scene/welcome.splat",
  image: "../assets/scene/welcome-2d.webp",
  config: "../assets/scene/scene.json",
} as const;

export type SceneAssets = {
  splat?: string;
  image?: string;
  config?: unknown;
};

export type SceneAssetModules = {
  urls: Readonly<Record<string, string>>;
  configs: Readonly<Record<string, unknown>>;
};

export function resolveSceneAssets(modules: SceneAssetModules): SceneAssets {
  const splat = modules.urls[SCENE_ASSET_PATHS.splat];
  const image = modules.urls[SCENE_ASSET_PATHS.image];
  const config = modules.configs[SCENE_ASSET_PATHS.config];

  return {
    ...(splat ? { splat } : {}),
    ...(image ? { image } : {}),
    ...(config === undefined ? {} : { config }),
  };
}

const urlModules = import.meta.glob("../assets/scene/*.{splat,webp}", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

const configModules = import.meta.glob("../assets/scene/scene.json", {
  eager: true,
  import: "default",
}) as Record<string, unknown>;

export const sceneAssets = resolveSceneAssets({ urls: urlModules, configs: configModules });
