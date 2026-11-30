import { cleanup, fireEvent, render, waitFor } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SceneCapabilities } from "./capabilities";
import SplatScene from "./SplatScene";
import styles from "./SplatScene.module.css";
import type { SplatViewerHandle } from "./splat";

const mocks = vi.hoisted(() => ({
  createSplatViewer: vi.fn(),
}));

vi.mock("./splat", () => ({
  createSplatViewer: mocks.createSplatViewer,
}));

type CreateOptions = {
  container: HTMLElement;
  splatUrl: string;
  onContextLost?: () => void;
};

const capabilities: SceneCapabilities = {
  webgl: true,
  saveData: false,
  canRender3d: true,
  quality: "high",
  pixelRatioCap: 1.5,
  renderScale: 1,
};

const makeHandle = (): SplatViewerHandle => ({
  camera: {} as SplatViewerHandle["camera"],
  renderer: {} as SplatViewerHandle["renderer"],
  setPaused: vi.fn(),
  setMotion: vi.fn(),
  setScroll: vi.fn(),
  dispose: vi.fn(async () => {}),
});

beforeEach(() => {
  mocks.createSplatViewer.mockReset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("SplatScene", () => {
  it("falls back without loading 3D when no splat is available", () => {
    const onStatus = vi.fn();

    render(() => <SplatScene active={false} onStatusChange={onStatus} />);

    expect(onStatus).toHaveBeenCalledWith("fallback");
    expect(mocks.createSplatViewer).not.toHaveBeenCalled();
  });

  it("falls back without loading 3D when WebGL is unavailable or saveData is on", async () => {
    const onStatus = vi.fn();
    mocks.createSplatViewer.mockResolvedValue(makeHandle());

    render(() => (
      <SplatScene
        splatUrl="/assets/welcome.splat"
        capabilities={{ ...capabilities, canRender3d: false }}
        active={false}
        onStatusChange={onStatus}
      />
    ));

    await waitFor(() => expect(onStatus).toHaveBeenCalledWith("fallback"));
    expect(mocks.createSplatViewer).not.toHaveBeenCalled();
  });

  it("loads 3D and reports ready", async () => {
    const onStatus = vi.fn();
    mocks.createSplatViewer.mockResolvedValue(makeHandle());

    render(() => (
      <SplatScene
        splatUrl="/assets/welcome.splat"
        capabilities={capabilities}
        active={false}
        onStatusChange={onStatus}
      />
    ));

    await waitFor(() => expect(onStatus).toHaveBeenCalledWith("ready"));
    expect(mocks.createSplatViewer).toHaveBeenCalledWith(
      expect.objectContaining({
        splatUrl: "/assets/welcome.splat",
        pixelRatioCap: 1.5,
        renderScale: 1,
      }),
    );
  });

  it("reports fallback when the viewer fails", async () => {
    const onStatus = vi.fn();
    mocks.createSplatViewer.mockRejectedValue(new Error("load failed"));

    render(() => (
      <SplatScene
        splatUrl="/assets/welcome.splat"
        capabilities={capabilities}
        active={false}
        onStatusChange={onStatus}
      />
    ));

    await waitFor(() => expect(onStatus).toHaveBeenCalledWith("fallback"));
  });

  it("reports fallback when the context is lost", async () => {
    let captured: CreateOptions | undefined;
    const onStatus = vi.fn();
    mocks.createSplatViewer.mockImplementation(async (options: CreateOptions) => {
      captured = options;
      return makeHandle();
    });

    render(() => (
      <SplatScene
        splatUrl="/assets/welcome.splat"
        capabilities={capabilities}
        active={false}
        onStatusChange={onStatus}
      />
    ));

    await waitFor(() => expect(onStatus).toHaveBeenCalledWith("ready"));
    captured?.onContextLost?.();

    expect(onStatus).toHaveBeenCalledWith("fallback");
  });

  it("crossfades only after Enter and readiness", async () => {
    const [active, setActive] = createSignal(false);
    const { container } = render(() => (
      <SplatScene
        splatUrl="/assets/welcome.splat"
        capabilities={capabilities}
        active={active()}
        onStatusChange={() => {}}
      />
    ));

    await waitFor(() => expect(mocks.createSplatViewer).toHaveBeenCalled());

    const scene = container.firstElementChild as HTMLElement;
    expect(scene.classList.contains(styles.visible ?? "")).toBe(false);

    setActive(true);

    await waitFor(() => expect(scene.classList.contains(styles.visible ?? "")).toBe(true));
  });

  it("pauses the viewer when the document is hidden", async () => {
    const handle = makeHandle();
    mocks.createSplatViewer.mockResolvedValue(handle);

    render(() => (
      <SplatScene
        splatUrl="/assets/welcome.splat"
        capabilities={capabilities}
        active={false}
        onStatusChange={() => {}}
      />
    ));

    await waitFor(() => expect(mocks.createSplatViewer).toHaveBeenCalled());

    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));

    expect(handle.setPaused).toHaveBeenCalledWith(true);
    hidden.mockRestore();
  });

  it("applies pointer motion only after Enter and readiness", async () => {
    const handle = makeHandle();
    const [active, setActive] = createSignal(false);
    mocks.createSplatViewer.mockResolvedValue(handle);

    render(() => (
      <SplatScene
        splatUrl="/assets/welcome.splat"
        capabilities={capabilities}
        active={active()}
        onStatusChange={() => {}}
      />
    ));

    await waitFor(() => expect(mocks.createSplatViewer).toHaveBeenCalled());
    fireEvent.pointerMove(window, {
      clientX: window.innerWidth / 2,
      clientY: window.innerHeight / 2,
    });
    expect(handle.setMotion).not.toHaveBeenCalled();

    setActive(true);

    await waitFor(() => {
      fireEvent.pointerMove(window, {
        clientX: window.innerWidth / 2,
        clientY: window.innerHeight / 2,
      });
      expect(handle.setMotion).toHaveBeenCalledWith(0, 0);
    });
  });

  it("uses landscape motion limits when the screen is rotated", async () => {
    const handle = makeHandle();
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("pointer: fine"),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
    vi.stubGlobal("screen", { orientation: { angle: 90 } });
    mocks.createSplatViewer.mockResolvedValue(handle);

    render(() => (
      <SplatScene
        splatUrl="/assets/welcome.splat"
        config={{ motion: { yaw: 0.18, pitch: 0.08, landscapeYaw: 0.1, landscapePitch: 0.06 } }}
        capabilities={capabilities}
        active={true}
        onStatusChange={() => {}}
      />
    ));

    await waitFor(() => expect(mocks.createSplatViewer).toHaveBeenCalled());
    fireEvent.pointerMove(window, {
      clientX: window.innerWidth,
      clientY: 0,
    });

    expect(handle.setMotion).toHaveBeenCalledWith(0.1, -0.06);
  });

  it("does not attach motion when reduced motion is enabled", async () => {
    const handle = makeHandle();
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
    mocks.createSplatViewer.mockResolvedValue(handle);

    render(() => (
      <SplatScene
        splatUrl="/assets/welcome.splat"
        capabilities={capabilities}
        active={true}
        onStatusChange={() => {}}
      />
    ));

    await waitFor(() => expect(mocks.createSplatViewer).toHaveBeenCalled());
    fireEvent.pointerMove(window, {
      clientX: window.innerWidth / 2,
      clientY: window.innerHeight / 2,
    });

    expect(handle.setMotion).not.toHaveBeenCalled();
  });

  it("forwards invitation scroll progress to the viewer", async () => {
    const handle = makeHandle();
    const [progress, setProgress] = createSignal(0);
    mocks.createSplatViewer.mockResolvedValue(handle);

    render(() => (
      <SplatScene
        splatUrl="/assets/welcome.splat"
        capabilities={capabilities}
        active={true}
        scrollProgress={progress}
        onStatusChange={() => {}}
      />
    ));

    await waitFor(() => expect(handle.setScroll).toHaveBeenCalledWith(0));

    setProgress(0.5);

    await waitFor(() => expect(handle.setScroll).toHaveBeenCalledWith(0.5));
  });

  it("applies gyro motion when permission is granted", async () => {
    const handle = makeHandle();
    mocks.createSplatViewer.mockResolvedValue(handle);

    render(() => (
      <SplatScene
        splatUrl="/assets/welcome.splat"
        capabilities={capabilities}
        active={true}
        gyroEnabled={true}
        onStatusChange={() => {}}
      />
    ));

    await waitFor(() => expect(mocks.createSplatViewer).toHaveBeenCalled());

    const baseline = new Event("deviceorientation") as DeviceOrientationEvent;
    Object.defineProperties(baseline, {
      beta: { value: 45 },
      gamma: { value: 45 },
    });
    window.dispatchEvent(baseline);
    expect(handle.setMotion).toHaveBeenLastCalledWith(0, 0);

    const moved = new Event("deviceorientation") as DeviceOrientationEvent;
    Object.defineProperties(moved, {
      beta: { value: 90 },
      gamma: { value: 90 },
    });
    window.dispatchEvent(moved);
    expect(handle.setMotion).toHaveBeenLastCalledWith(-0.1875, -0.045);
  });

  it("disposes the viewer on unmount", async () => {
    const handle = makeHandle();
    mocks.createSplatViewer.mockResolvedValue(handle);

    const result = render(() => (
      <SplatScene
        splatUrl="/assets/welcome.splat"
        capabilities={capabilities}
        active={false}
        onStatusChange={() => {}}
      />
    ));

    await waitFor(() => expect(mocks.createSplatViewer).toHaveBeenCalled());
    result.unmount();

    expect(handle.dispose).toHaveBeenCalledTimes(1);
  });
});
