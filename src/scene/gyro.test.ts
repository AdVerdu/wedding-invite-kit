import { afterEach, describe, expect, it, vi } from "vitest";
import { requestGyroPermission } from "./gyro";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("requestGyroPermission", () => {
  it("reports unsupported without DeviceOrientationEvent", async () => {
    vi.stubGlobal("DeviceOrientationEvent", undefined);

    await expect(requestGyroPermission()).resolves.toBe("unsupported");
  });

  it("grants access when the platform has no permission prompt", async () => {
    vi.stubGlobal("DeviceOrientationEvent", {});

    await expect(requestGyroPermission()).resolves.toBe("granted");
  });

  it("reflects the permission prompt result", async () => {
    vi.stubGlobal("DeviceOrientationEvent", {
      requestPermission: vi.fn(async () => "granted" as const),
    });
    await expect(requestGyroPermission()).resolves.toBe("granted");

    vi.stubGlobal("DeviceOrientationEvent", {
      requestPermission: vi.fn(async () => "denied" as const),
    });
    await expect(requestGyroPermission()).resolves.toBe("denied");
  });

  it("treats a rejected prompt as denied", async () => {
    vi.stubGlobal("DeviceOrientationEvent", {
      requestPermission: vi.fn(async () => {
        throw new Error("not allowed");
      }),
    });

    await expect(requestGyroPermission()).resolves.toBe("denied");
  });
});
