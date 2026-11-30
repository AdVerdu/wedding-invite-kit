export type CanvasLike = {
  getContext: (contextId: string) => unknown;
};

export type SaveDataNavigator = {
  connection?: {
    saveData?: boolean;
  };
};

export type CapabilityNavigator = SaveDataNavigator & {
  deviceMemory?: number;
  hardwareConcurrency?: number;
};

export type SceneQuality = "high" | "low" | "fallback";

export type SceneCapabilities = {
  webgl: boolean;
  saveData: boolean;
  canRender3d: boolean;
  quality: SceneQuality;
  pixelRatioCap: number;
  renderScale: number;
};

const currentNavigator = (): CapabilityNavigator | null => {
  if (typeof navigator === "undefined") {
    return null;
  }
  return navigator as CapabilityNavigator;
};

export function detectWebgl(
  createCanvas: () => CanvasLike = () => document.createElement("canvas"),
): boolean {
  if (typeof document === "undefined") {
    return false;
  }

  try {
    const canvas = createCanvas();
    return canvas.getContext("webgl2") !== null || canvas.getContext("webgl") !== null;
  } catch {
    return false;
  }
}

export function isSaveDataEnabled(
  navigatorValue: SaveDataNavigator | null | undefined = currentNavigator(),
): boolean {
  return navigatorValue?.connection?.saveData === true;
}

export function getSceneCapabilities(
  options: {
    webgl?: boolean;
    saveData?: boolean;
    deviceMemory?: number;
    hardwareConcurrency?: number;
  } = {},
): SceneCapabilities {
  const navigatorValue = currentNavigator();
  const webgl = options.webgl ?? detectWebgl();
  const saveData = options.saveData ?? isSaveDataEnabled(navigatorValue);
  const deviceMemory = options.deviceMemory ?? navigatorValue?.deviceMemory;
  const hardwareConcurrency = options.hardwareConcurrency ?? navigatorValue?.hardwareConcurrency;
  const canRender3d = webgl && !saveData;
  const lowEnd =
    (deviceMemory !== undefined && deviceMemory <= 2) ||
    (hardwareConcurrency !== undefined && hardwareConcurrency <= 2);
  const quality: SceneQuality = !canRender3d ? "fallback" : lowEnd ? "low" : "high";

  return {
    webgl,
    saveData,
    canRender3d,
    quality,
    pixelRatioCap: quality === "high" ? 1.5 : 1,
    renderScale: quality === "low" ? 0.85 : 1,
  };
}

export function resolvePixelRatio(dpr: number, cap: number, scale: number): number {
  const safeDpr = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const safeCap = Number.isFinite(cap) && cap > 0 ? cap : 1;
  const safeScale = Number.isFinite(scale) && scale > 0 ? Math.min(scale, 1) : 1;
  return Math.min(safeDpr, safeCap) * safeScale;
}
