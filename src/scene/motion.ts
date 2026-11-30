export type MotionLimits = {
  yaw: number;
  pitch: number;
  gyroYawRange?: number;
  gyroPitchRange?: number;
};

export type MotionTarget = {
  yaw: number;
  pitch: number;
};

export type GyroBaseline = {
  beta: number;
  gamma: number;
};

export type ResponsiveMotionLimits = MotionLimits & {
  landscapeYaw?: number;
  landscapePitch?: number;
};

export type ScreenOrientationSource = {
  screen?: {
    orientation?: {
      angle?: number;
    };
  };
  orientation?: number;
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const normalized = (value: number): number => clamp(value, -1, 1);

const snapZero = (value: number): number => (Math.abs(value) < 1e-12 ? 0 : value);

export function pointerToTarget(x: number, y: number, limits: MotionLimits): MotionTarget {
  return {
    yaw: normalized(x) * limits.yaw,
    pitch: normalized(y) * limits.pitch,
  };
}

const wrapDegrees = (value: number): number => ((((value + 180) % 360) + 360) % 360) - 180;

const GYRO_YAW_RANGE = 60;
const GYRO_PITCH_RANGE = 120;

export function normalizeOrientationAngle(angle: number): number {
  if (!Number.isFinite(angle)) {
    return 0;
  }
  const snapped = Math.round(angle / 90) * 90;
  return ((snapped % 360) + 360) % 360;
}

export function screenOrientationAngle(
  source: ScreenOrientationSource = globalThis as ScreenOrientationSource,
): number {
  return normalizeOrientationAngle(source.screen?.orientation?.angle ?? source.orientation ?? 0);
}

export function resolveMotionLimits(
  limits: ResponsiveMotionLimits,
  orientation: number,
): MotionLimits {
  const angle = normalizeOrientationAngle(orientation);
  if (angle === 90 || angle === 270) {
    const yaw = limits.landscapeYaw ?? limits.yaw;
    const pitch = limits.landscapePitch ?? limits.pitch;
    return {
      yaw,
      pitch,
      gyroYawRange: limits.yaw > 0 ? GYRO_YAW_RANGE * (yaw / limits.yaw) : GYRO_YAW_RANGE,
      gyroPitchRange:
        limits.pitch > 0 ? GYRO_PITCH_RANGE * (pitch / limits.pitch) : GYRO_PITCH_RANGE,
    };
  }
  return { yaw: limits.yaw, pitch: limits.pitch };
}

export function gyroToTarget(
  beta: number,
  gamma: number,
  baseline: GyroBaseline,
  limits: MotionLimits,
  orientation = 0,
): MotionTarget {
  if (!Number.isFinite(beta) || !Number.isFinite(gamma)) {
    return { yaw: 0, pitch: 0 };
  }

  const betaDelta = wrapDegrees(beta - baseline.beta);
  const gammaDelta = wrapDegrees(gamma - baseline.gamma);
  const radians = (normalizeOrientationAngle(orientation) * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const screenBeta = betaDelta * cos - gammaDelta * sin;
  const screenGamma = gammaDelta * cos + betaDelta * sin;
  const yawRange =
    limits.gyroYawRange !== undefined && limits.gyroYawRange > 0
      ? limits.gyroYawRange
      : GYRO_YAW_RANGE;
  const pitchRange =
    limits.gyroPitchRange !== undefined && limits.gyroPitchRange > 0
      ? limits.gyroPitchRange
      : GYRO_PITCH_RANGE;

  return {
    yaw: snapZero(normalized((0 - screenGamma) / yawRange) * limits.yaw),
    pitch: snapZero(normalized((0 - screenBeta) / pitchRange) * limits.pitch),
  };
}

export function dampValue(current: number, target: number, factor: number): number {
  const alpha = clamp(factor, 0, 1);
  return current + (target - current) * alpha;
}

export function damp(current: MotionTarget, target: MotionTarget, factor: number): MotionTarget {
  return {
    yaw: dampValue(current.yaw, target.yaw, factor),
    pitch: dampValue(current.pitch, target.pitch, factor),
  };
}

export function dampFactor(lambda: number, dt: number): number {
  if (!Number.isFinite(lambda) || !Number.isFinite(dt) || lambda <= 0 || dt <= 0) {
    return 0;
  }
  return 1 - Math.exp(-lambda * dt);
}

export function motionSettled(
  current: MotionTarget,
  target: MotionTarget,
  epsilon = 0.0005,
): boolean {
  return (
    Math.abs(current.yaw - target.yaw) <= epsilon &&
    Math.abs(current.pitch - target.pitch) <= epsilon
  );
}

export function prefersReducedMotion(): boolean {
  return (
    typeof globalThis.matchMedia === "function" &&
    globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function hasFinePointer(): boolean {
  if (typeof globalThis.matchMedia !== "function") {
    return true;
  }
  return globalThis.matchMedia("(pointer: fine)").matches;
}
