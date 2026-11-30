import { fireEvent } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";
import { attachSceneMotion } from "./useSceneMotion";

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
  vi.restoreAllMocks();
});

describe("attachSceneMotion", () => {
  it("attaches pointer motion and cleans it up", () => {
    vi.stubGlobal("matchMedia", (query: string) => mediaQuery(query.includes("pointer: fine")));
    const setMotion = vi.fn();
    const detach = attachSceneMotion({ gyroEnabled: false, limits: () => limits, setMotion });

    fireEvent.pointerMove(window, {
      clientX: window.innerWidth / 2,
      clientY: window.innerHeight / 2,
    });
    expect(setMotion).toHaveBeenCalledWith(0, 0);

    detach();
    const calls = setMotion.mock.calls.length;
    fireEvent.pointerMove(window, { clientX: 0, clientY: 0 });
    expect(setMotion).toHaveBeenCalledTimes(calls);
  });

  it("calibrates the first gyro event as neutral and maps deltas", () => {
    const setMotion = vi.fn();
    const detach = attachSceneMotion({ gyroEnabled: true, limits: () => limits, setMotion });

    const baseline = new Event("deviceorientation") as DeviceOrientationEvent;
    Object.defineProperties(baseline, { beta: { value: 45 }, gamma: { value: 45 } });
    window.dispatchEvent(baseline);
    expect(setMotion).toHaveBeenLastCalledWith(0, 0);

    const moved = new Event("deviceorientation") as DeviceOrientationEvent;
    Object.defineProperties(moved, { beta: { value: 90 }, gamma: { value: 90 } });
    window.dispatchEvent(moved);
    expect(setMotion).toHaveBeenLastCalledWith(-0.1875, -0.045);

    detach();
    const calls = setMotion.mock.calls.length;
    window.dispatchEvent(moved);
    expect(setMotion).toHaveBeenCalledTimes(calls);
  });

  it("resets the gyro baseline when the screen orientation changes", () => {
    const orientationListeners = new Map<string, EventListener>();
    const orientation = {
      angle: 0,
      addEventListener: vi.fn((type: string, listener: EventListener) => {
        orientationListeners.set(type, listener);
      }),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal("screen", { orientation });

    const setMotion = vi.fn();
    const detach = attachSceneMotion({
      gyroEnabled: true,
      limits: () => limits,
      setMotion,
    });

    const neutral = new Event("deviceorientation") as DeviceOrientationEvent;
    Object.defineProperties(neutral, { beta: { value: 45 }, gamma: { value: 45 } });
    window.dispatchEvent(neutral);
    expect(setMotion).toHaveBeenLastCalledWith(0, 0);

    const portraitTilt = new Event("deviceorientation") as DeviceOrientationEvent;
    Object.defineProperties(portraitTilt, { beta: { value: 45 }, gamma: { value: 105 } });
    window.dispatchEvent(portraitTilt);
    expect(setMotion).toHaveBeenLastCalledWith(-0.25, 0);

    orientation.angle = 90;
    orientationListeners.get("change")?.(new Event("change"));
    expect(setMotion).toHaveBeenLastCalledWith(0, 0);

    window.dispatchEvent(neutral);
    expect(setMotion).toHaveBeenLastCalledWith(0, 0);

    const landscapeTilt = new Event("deviceorientation") as DeviceOrientationEvent;
    Object.defineProperties(landscapeTilt, { beta: { value: 45 }, gamma: { value: 105 } });
    window.dispatchEvent(landscapeTilt);
    expect(setMotion).toHaveBeenLastCalledWith(0, 0.06);

    detach();
    expect(orientation.removeEventListener).toHaveBeenCalledWith("change", expect.any(Function));
  });

  it("ignores gyro events with missing or non-finite values", () => {
    const setMotion = vi.fn();
    const detach = attachSceneMotion({ gyroEnabled: true, limits: () => limits, setMotion });

    const missing = new Event("deviceorientation") as DeviceOrientationEvent;
    Object.defineProperties(missing, { beta: { value: null }, gamma: { value: 45 } });
    window.dispatchEvent(missing);

    const invalid = new Event("deviceorientation") as DeviceOrientationEvent;
    Object.defineProperties(invalid, {
      beta: { value: Number.NaN },
      gamma: { value: 45 },
    });
    window.dispatchEvent(invalid);

    expect(setMotion).not.toHaveBeenCalled();
    detach();
  });

  it("does not attach motion when reduced motion is enabled", () => {
    vi.stubGlobal("matchMedia", (query: string) =>
      mediaQuery(query.includes("prefers-reduced-motion")),
    );
    const setMotion = vi.fn();
    const detach = attachSceneMotion({ gyroEnabled: false, limits: () => limits, setMotion });

    fireEvent.pointerMove(window, { clientX: 0, clientY: 0 });

    expect(setMotion).not.toHaveBeenCalled();
    detach();
  });

  it("does not attach pointer motion for coarse pointers", () => {
    vi.stubGlobal("matchMedia", () => mediaQuery(false));
    const setMotion = vi.fn();
    const detach = attachSceneMotion({ gyroEnabled: false, limits: () => limits, setMotion });

    fireEvent.pointerMove(window, { clientX: 0, clientY: 0 });

    expect(setMotion).not.toHaveBeenCalled();
    detach();
  });
});
