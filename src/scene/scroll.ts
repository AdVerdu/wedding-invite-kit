import type { SceneVector3 } from "./config";

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export function clampProgress(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return clamp(value, 0, 1);
}

export function scrollProgressFrom(
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number,
): number {
  const range = scrollHeight - clientHeight;
  if (!Number.isFinite(range) || range <= 0) {
    return 0;
  }
  return clampProgress(scrollTop / range);
}

export function smoothstep(progress: number): number {
  const value = clampProgress(progress);
  return value * value * (3 - 2 * value);
}

export function scrollTargetFor(progress: number, reducedMotion: boolean): number {
  return reducedMotion ? 0 : clampProgress(progress);
}

export function normalizeDirection(from: SceneVector3, to: SceneVector3): SceneVector3 | null {
  const x = to[0] - from[0];
  const y = to[1] - from[1];
  const z = to[2] - from[2];
  const length = Math.hypot(x, y, z);

  if (!Number.isFinite(length) || length === 0) {
    return null;
  }

  return [x / length, y / length, z / length];
}

export function resolveScrollDirection(
  forward: SceneVector3,
  direction: SceneVector3 | null,
): SceneVector3 {
  if (direction === null) {
    return forward;
  }
  return normalizeDirection([0, 0, 0], direction) ?? forward;
}

export function railOffset(
  forward: SceneVector3,
  distance: number,
  progress: number,
): SceneVector3 {
  const factor = Math.max(0, distance) * smoothstep(progress);
  return [forward[0] * factor, forward[1] * factor, forward[2] * factor];
}

export function headLookDirection(forward: SceneVector3, yaw: number, pitch: number): SceneVector3 {
  const length = Math.hypot(forward[0], forward[1], forward[2]);
  const normalized: SceneVector3 =
    length > 0 ? [forward[0] / length, forward[1] / length, forward[2] / length] : [0, 0, 1];

  const initialYaw = Math.atan2(normalized[0], normalized[2]);
  const initialPitch = Math.asin(clamp(normalized[1], -1, 1));
  const totalYaw = initialYaw - yaw;
  const totalPitch = clamp(initialPitch - pitch, -Math.PI / 2 + 0.1, Math.PI / 2 - 0.1);

  return [
    Math.cos(totalPitch) * Math.sin(totalYaw),
    Math.sin(totalPitch),
    Math.cos(totalPitch) * Math.cos(totalYaw),
  ];
}
