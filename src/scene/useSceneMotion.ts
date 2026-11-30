import { createEffect, onCleanup } from "solid-js";
import {
  type GyroBaseline,
  gyroToTarget,
  hasFinePointer,
  type MotionLimits,
  pointerToTarget,
  prefersReducedMotion,
  screenOrientationAngle,
} from "./motion";

export type SceneMotion = {
  gyroEnabled: boolean;
  limits: () => MotionLimits;
  setMotion: (yaw: number, pitch: number) => void;
};

export type UseSceneMotionOptions = {
  active: () => boolean;
  gyroEnabled: () => boolean;
  limits: () => MotionLimits;
  setMotion: (yaw: number, pitch: number) => void;
};

export function attachSceneMotion(options: SceneMotion): () => void {
  if (prefersReducedMotion()) {
    return () => {};
  }

  let removeListener = () => {};

  if (options.gyroEnabled) {
    let baseline: GyroBaseline | null = null;
    const onOrientation = (event: DeviceOrientationEvent) => {
      const { beta, gamma } = event;
      if (beta === null || gamma === null || !Number.isFinite(beta) || !Number.isFinite(gamma)) {
        return;
      }
      if (baseline === null) {
        baseline = { beta, gamma };
        options.setMotion(0, 0);
        return;
      }
      const target = gyroToTarget(
        beta,
        gamma,
        baseline,
        options.limits(),
        screenOrientationAngle(),
      );
      options.setMotion(target.yaw, target.pitch);
    };

    const resetBaseline = () => {
      baseline = null;
      options.setMotion(0, 0);
    };

    window.addEventListener("deviceorientation", onOrientation);
    removeListener = () => window.removeEventListener("deviceorientation", onOrientation);

    const orientation = typeof screen === "undefined" ? undefined : screen.orientation;
    if (orientation && typeof orientation.addEventListener === "function") {
      orientation.addEventListener("change", resetBaseline);
      const removeDeviceOrientation = removeListener;
      removeListener = () => {
        removeDeviceOrientation();
        orientation.removeEventListener("change", resetBaseline);
      };
    } else if (typeof window !== "undefined") {
      window.addEventListener("orientationchange", resetBaseline);
      const removeDeviceOrientation = removeListener;
      removeListener = () => {
        removeDeviceOrientation();
        window.removeEventListener("orientationchange", resetBaseline);
      };
    }
  } else if (hasFinePointer()) {
    const onPointerMove = (event: PointerEvent) => {
      const x = (event.clientX / window.innerWidth) * 2 - 1;
      const y = (event.clientY / window.innerHeight) * 2 - 1;
      const target = pointerToTarget(x, y, options.limits());
      options.setMotion(target.yaw, target.pitch);
    };
    window.addEventListener("pointermove", onPointerMove);
    removeListener = () => window.removeEventListener("pointermove", onPointerMove);
  }

  return () => {
    removeListener();
    options.setMotion(0, 0);
  };
}

export function useSceneMotion(options: UseSceneMotionOptions): void {
  createEffect(() => {
    if (!options.active()) {
      return;
    }

    const detach = attachSceneMotion({
      gyroEnabled: options.gyroEnabled(),
      limits: options.limits,
      setMotion: options.setMotion,
    });

    onCleanup(detach);
  });
}
