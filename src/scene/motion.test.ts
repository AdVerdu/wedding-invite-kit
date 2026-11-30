import { afterEach, describe, expect, it, vi } from "vitest";
import {
  damp,
  dampFactor,
  dampValue,
  gyroToTarget,
  hasFinePointer,
  motionSettled,
  normalizeOrientationAngle,
  pointerToTarget,
  prefersReducedMotion,
  resolveMotionLimits,
  screenOrientationAngle,
} from "./motion";

const limits = { yaw: 0.25, pitch: 0.12 };

const mediaQuery = (matches: boolean) => ({
  matches,
  media: "",
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => false,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("motion", () => {
  it("maps pointer position to clamped motion targets", () => {
    expect(pointerToTarget(0, 0, limits)).toEqual({ yaw: 0, pitch: 0 });
    expect(pointerToTarget(1, -1, limits)).toEqual({ yaw: 0.25, pitch: -0.12 });
    expect(pointerToTarget(2, -2, limits)).toEqual({ yaw: 0.25, pitch: -0.12 });
  });

  it("maps gyro deltas from a neutral baseline to clamped targets", () => {
    const baseline = { beta: 45, gamma: 45 };

    expect(gyroToTarget(45, 45, baseline, limits)).toEqual({ yaw: 0, pitch: 0 });
    expect(gyroToTarget(90, 90, baseline, limits)).toEqual({ yaw: -0.1875, pitch: -0.045 });
    expect(gyroToTarget(135, 135, baseline, limits)).toEqual({ yaw: -0.25, pitch: -0.09 });
    expect(gyroToTarget(165, 105, baseline, limits)).toEqual({ yaw: -0.25, pitch: -0.12 });
    expect(gyroToTarget(0, 0, baseline, limits)).toEqual({ yaw: 0.1875, pitch: 0.045 });
  });

  it("normalizes screen orientation angles to 0, 90, 180, or 270", () => {
    expect(normalizeOrientationAngle(0)).toBe(0);
    expect(normalizeOrientationAngle(90)).toBe(90);
    expect(normalizeOrientationAngle(180)).toBe(180);
    expect(normalizeOrientationAngle(270)).toBe(270);
    expect(normalizeOrientationAngle(-90)).toBe(270);
    expect(normalizeOrientationAngle(450)).toBe(90);
    expect(normalizeOrientationAngle(Number.NaN)).toBe(0);
  });

  it("reads the current screen orientation", () => {
    expect(screenOrientationAngle({ screen: { orientation: { angle: 90 } } })).toBe(90);
    expect(screenOrientationAngle({ orientation: -90 })).toBe(270);
    expect(screenOrientationAngle({})).toBe(0);
  });

  it("maps device tilt through the current screen orientation", () => {
    const baseline = { beta: 45, gamma: 45 };

    expect(gyroToTarget(45, 105, baseline, limits, 90)).toEqual({ yaw: 0, pitch: 0.06 });
    expect(gyroToTarget(105, 45, baseline, limits, 90)).toEqual({ yaw: -0.25, pitch: 0 });
    expect(gyroToTarget(45, 105, baseline, limits, 270)).toEqual({ yaw: 0, pitch: -0.06 });
    expect(gyroToTarget(105, 45, baseline, limits, 270)).toEqual({ yaw: 0.25, pitch: 0 });
  });

  it("selects landscape limits only in landscape orientations", () => {
    const responsive = {
      yaw: 0.18,
      pitch: 0.08,
      landscapeYaw: 0.1,
      landscapePitch: 0.06,
    };

    expect(resolveMotionLimits(responsive, 0)).toEqual({ yaw: 0.18, pitch: 0.08 });
    expect(resolveMotionLimits(responsive, 180)).toEqual({ yaw: 0.18, pitch: 0.08 });

    const landscape = resolveMotionLimits(responsive, 90);
    expect(landscape.yaw).toBe(0.1);
    expect(landscape.pitch).toBe(0.06);
    expect(landscape.gyroYawRange).toBeCloseTo(33.333, 3);
    expect(landscape.gyroPitchRange).toBeCloseTo(90, 6);
    expect(resolveMotionLimits(responsive, 270)).toEqual(landscape);
    expect(resolveMotionLimits({ yaw: 0.18, pitch: 0.08 }, 90)).toEqual({
      yaw: 0.18,
      pitch: 0.08,
      gyroYawRange: 60,
      gyroPitchRange: 120,
    });
  });

  it("preserves the degrees-per-radian gain with landscape limits", () => {
    const baseline = { beta: 45, gamma: 45 };
    const landscape = resolveMotionLimits(
      { yaw: 0.18, pitch: 0.08, landscapeYaw: 0.1, landscapePitch: 0.06 },
      90,
    );

    const yawTarget = gyroToTarget(75, 45, baseline, landscape, 90);
    expect(yawTarget.yaw).toBeCloseTo(-0.09, 10);
    expect(yawTarget.pitch).toBe(0);

    const pitchTarget = gyroToTarget(45, 75, baseline, landscape, 90);
    expect(pitchTarget.yaw).toBe(0);
    expect(pitchTarget.pitch).toBeCloseTo(0.02, 10);
  });

  it("takes the shortest path across the beta wrap", () => {
    const baseline = { beta: 170, gamma: 0 };

    expect(gyroToTarget(-170, 0, baseline, limits).pitch).toBeCloseTo((-20 / 120) * 0.12);
  });

  it("ignores non-finite gyro values", () => {
    const baseline = { beta: 0, gamma: 0 };

    expect(gyroToTarget(Number.NaN, 45, baseline, limits)).toEqual({ yaw: 0, pitch: 0 });
    expect(gyroToTarget(45, Number.POSITIVE_INFINITY, baseline, limits)).toEqual({
      yaw: 0,
      pitch: 0,
    });
  });

  it("damps current motion toward the target", () => {
    const current = { yaw: 0, pitch: 0 };
    const target = { yaw: 1, pitch: -1 };

    expect(damp(current, target, 0)).toEqual(current);
    expect(damp(current, target, 0.5)).toEqual({ yaw: 0.5, pitch: -0.5 });
    expect(damp(current, target, 1)).toEqual(target);
  });

  it("damps a scalar toward the target", () => {
    expect(dampValue(0, 1, 0)).toBe(0);
    expect(dampValue(0, 1, 0.25)).toBe(0.25);
    expect(dampValue(0, 1, 1)).toBe(1);
    expect(dampValue(0, 1, 2)).toBe(1);
  });

  it("computes a frame-rate-independent damping factor", () => {
    expect(dampFactor(10, 0)).toBe(0);
    expect(dampFactor(10, -1)).toBe(0);
    expect(dampFactor(0, 1)).toBe(0);
    expect(dampFactor(Number.NaN, 1)).toBe(0);
    expect(dampFactor(10, 0.1)).toBeCloseTo(1 - Math.exp(-1));
    expect(dampFactor(10, 1)).toBeCloseTo(1 - Math.exp(-10));
    expect(dampFactor(10, 0.2)).toBeGreaterThan(dampFactor(10, 0.1));
  });

  it("detects settled motion within an epsilon", () => {
    expect(motionSettled({ yaw: 0, pitch: 0 }, { yaw: 0, pitch: 0 })).toBe(true);
    expect(motionSettled({ yaw: 0.0004, pitch: -0.0004 }, { yaw: 0, pitch: 0 })).toBe(true);
    expect(motionSettled({ yaw: 0.01, pitch: 0 }, { yaw: 0, pitch: 0 })).toBe(false);
    expect(motionSettled({ yaw: 0.01, pitch: 0 }, { yaw: 0, pitch: 0 }, 0.02)).toBe(true);
  });

  it("reads reduced motion and pointer capabilities", () => {
    vi.stubGlobal("matchMedia", (query: string) =>
      mediaQuery(query.includes("prefers-reduced-motion")),
    );
    expect(prefersReducedMotion()).toBe(true);
    expect(hasFinePointer()).toBe(false);

    vi.stubGlobal("matchMedia", (query: string) => mediaQuery(query.includes("pointer: fine")));
    expect(prefersReducedMotion()).toBe(false);
    expect(hasFinePointer()).toBe(true);

    vi.stubGlobal("matchMedia", undefined);
    expect(prefersReducedMotion()).toBe(false);
    expect(hasFinePointer()).toBe(true);
  });
});
