export type GyroPermission = "granted" | "denied" | "unsupported";

type PermissionRequestableDeviceOrientation = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<"granted" | "denied">;
};

export async function requestGyroPermission(): Promise<GyroPermission> {
  const orientation = globalThis.DeviceOrientationEvent as
    | PermissionRequestableDeviceOrientation
    | undefined;

  if (!orientation) {
    return "unsupported";
  }

  if (typeof orientation.requestPermission !== "function") {
    return "granted";
  }

  try {
    return (await orientation.requestPermission()) === "granted" ? "granted" : "denied";
  } catch {
    return "denied";
  }
}
