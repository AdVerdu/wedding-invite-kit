export type SceneVector3 = readonly [number, number, number];
export type SceneQuaternion = readonly [number, number, number, number];

export type SceneConfig = {
  version: 1;
  splat: {
    position: SceneVector3;
    rotation: SceneQuaternion;
    scale: number;
  };
  camera: {
    position: SceneVector3;
    target: SceneVector3;
  };
  motion: {
    yaw: number;
    pitch: number;
    landscapeYaw: number;
    landscapePitch: number;
  };
  scroll: {
    distance: number;
    direction: SceneVector3 | null;
  };
};

export const DEFAULT_SCENE_CONFIG: SceneConfig = {
  version: 1,
  splat: {
    position: [0, 0, 0],
    rotation: [0, 0, 0, 1],
    scale: 1,
  },
  camera: {
    position: [0, 1.6, 5],
    target: [0, 1, 0],
  },
  motion: {
    yaw: 0.25,
    pitch: 0.12,
    landscapeYaw: 0.25,
    landscapePitch: 0.12,
  },
  scroll: {
    distance: 0,
    direction: null,
  },
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const readVector3 = (value: unknown, fallback: SceneVector3): SceneVector3 => {
  if (!Array.isArray(value) || value.length !== 3) {
    return fallback;
  }
  const [x, y, z] = value;
  return isFiniteNumber(x) && isFiniteNumber(y) && isFiniteNumber(z) ? [x, y, z] : fallback;
};

const readOptionalVector3 = (value: unknown): SceneVector3 | null => {
  if (!Array.isArray(value) || value.length !== 3) {
    return null;
  }
  const [x, y, z] = value;
  return isFiniteNumber(x) && isFiniteNumber(y) && isFiniteNumber(z) ? [x, y, z] : null;
};

const readQuaternion = (value: unknown, fallback: SceneQuaternion): SceneQuaternion => {
  if (!Array.isArray(value) || value.length !== 4) {
    return fallback;
  }
  const [x, y, z, w] = value;
  return isFiniteNumber(x) && isFiniteNumber(y) && isFiniteNumber(z) && isFiniteNumber(w)
    ? [x, y, z, w]
    : fallback;
};

const readPositive = (value: unknown, fallback: number): number =>
  isFiniteNumber(value) && value > 0 ? value : fallback;

const readNonNegative = (value: unknown, fallback: number): number =>
  isFiniteNumber(value) && value >= 0 ? value : fallback;

export function parseSceneConfig(value: unknown): SceneConfig {
  if (!isRecord(value)) {
    return DEFAULT_SCENE_CONFIG;
  }

  if (value.version !== undefined && value.version !== 1) {
    return DEFAULT_SCENE_CONFIG;
  }

  const splat = isRecord(value.splat) ? value.splat : {};
  const camera = isRecord(value.camera) ? value.camera : {};
  const motion = isRecord(value.motion) ? value.motion : {};
  const scroll = isRecord(value.scroll) ? value.scroll : {};

  const yaw = readNonNegative(motion.yaw, DEFAULT_SCENE_CONFIG.motion.yaw);
  const pitch = readNonNegative(motion.pitch, DEFAULT_SCENE_CONFIG.motion.pitch);

  return {
    version: 1,
    splat: {
      position: readVector3(splat.position, DEFAULT_SCENE_CONFIG.splat.position),
      rotation: readQuaternion(splat.rotation, DEFAULT_SCENE_CONFIG.splat.rotation),
      scale: readPositive(splat.scale, DEFAULT_SCENE_CONFIG.splat.scale),
    },
    camera: {
      position: readVector3(camera.position, DEFAULT_SCENE_CONFIG.camera.position),
      target: readVector3(camera.target, DEFAULT_SCENE_CONFIG.camera.target),
    },
    motion: {
      yaw,
      pitch,
      landscapeYaw: readNonNegative(motion.landscapeYaw, yaw),
      landscapePitch: readNonNegative(motion.landscapePitch, pitch),
    },
    scroll: {
      distance: readNonNegative(scroll.distance, DEFAULT_SCENE_CONFIG.scroll.distance),
      direction: readOptionalVector3(scroll.direction),
    },
  };
}
