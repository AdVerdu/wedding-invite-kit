import type { PerspectiveCamera, WebGLRenderer } from "three";
import { resolvePixelRatio } from "./capabilities";
import type { SceneConfig } from "./config";
import {
  damp,
  dampFactor,
  dampValue,
  type MotionTarget,
  motionSettled,
  prefersReducedMotion,
} from "./motion";
import {
  headLookDirection,
  normalizeDirection,
  railOffset,
  resolveScrollDirection,
  scrollTargetFor,
} from "./scroll";

type SplatViewerOptions = {
  rootElement?: HTMLElement;
  renderer?: WebGLRenderer;
  camera?: PerspectiveCamera;
  selfDrivenMode?: boolean;
  useBuiltInControls?: boolean;
  sharedMemoryForWorkers?: boolean;
  gpuAcceleratedSort?: boolean;
  renderMode?: number;
  sceneRevealMode?: number;
  logLevel?: number;
};

type SplatSceneOptions = {
  showLoadingUI?: boolean;
  position?: readonly [number, number, number];
  rotation?: readonly [number, number, number, number];
  scale?: readonly [number, number, number];
  format?: number;
};

type SplatViewerInstance = {
  addSplatScene: (url: string, options?: SplatSceneOptions) => Promise<void>;
  update: () => void;
  render: () => void;
  dispose: () => Promise<void>;
};

type SplatModule = {
  Viewer: new (options: SplatViewerOptions) => SplatViewerInstance;
  SceneFormat: {
    Splat: number;
  };
  RenderMode: {
    Always: number;
  };
  SceneRevealMode: {
    Instant: number;
  };
  LogLevel: {
    None: number;
  };
};

export type SplatViewerHandle = {
  camera: PerspectiveCamera;
  renderer: WebGLRenderer;
  setPaused: (paused: boolean) => void;
  setMotion: (yaw: number, pitch: number) => void;
  setScroll: (progress: number) => void;
  dispose: () => Promise<void>;
};

export type CreateSplatViewerOptions = {
  container: HTMLElement;
  splatUrl: string;
  config: SceneConfig;
  pixelRatioCap?: number;
  renderScale?: number;
  onContextLost?: () => void;
};

const loadSplatModule = async (): Promise<SplatModule> => {
  const module = (await import("@mkkellogg/gaussian-splats-3d")) as unknown as SplatModule;
  return module;
};

export async function createSplatViewer(
  options: CreateSplatViewerOptions,
): Promise<SplatViewerHandle> {
  const [module, THREE] = await Promise.all([loadSplatModule(), import("three")]);

  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(
    resolvePixelRatio(
      globalThis.devicePixelRatio || 1,
      options.pixelRatioCap ?? 1.5,
      options.renderScale ?? 1,
    ),
  );
  renderer.setClearColor(0x000000, 0);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  const baseTarget = new THREE.Vector3().fromArray(options.config.camera.target);
  const basePosition = new THREE.Vector3().fromArray(options.config.camera.position);
  const baseDirection =
    normalizeDirection(options.config.camera.position, options.config.camera.target) ??
    ([0, 0, -1] as const);
  const scrollDirection = resolveScrollDirection(baseDirection, options.config.scroll.direction);
  const baseDistance = basePosition.distanceTo(baseTarget) || 1;
  const cameraTarget = new THREE.Vector3();
  const railVector = new THREE.Vector3();
  const lookVector = new THREE.Vector3();
  let motionCurrent: MotionTarget = { yaw: 0, pitch: 0 };
  let motionTarget: MotionTarget = { yaw: 0, pitch: 0 };
  let scrollCurrent = 0;
  let scrollTarget = 0;

  camera.up.set(0, 1, 0);

  const applyCamera = () => {
    railVector.fromArray(
      railOffset(scrollDirection, options.config.scroll.distance, scrollCurrent),
    );
    camera.position.copy(basePosition).add(railVector);
    lookVector.fromArray(headLookDirection(baseDirection, motionCurrent.yaw, motionCurrent.pitch));
    cameraTarget.copy(camera.position).addScaledVector(lookVector, baseDistance);
    camera.lookAt(cameraTarget);
    camera.updateMatrixWorld();
  };

  applyCamera();

  const viewer = new module.Viewer({
    rootElement: options.container,
    renderer,
    camera,
    selfDrivenMode: false,
    useBuiltInControls: false,
    sharedMemoryForWorkers: false,
    gpuAcceleratedSort: false,
    renderMode: module.RenderMode.Always,
    sceneRevealMode: module.SceneRevealMode.Instant,
    logLevel: module.LogLevel.None,
  });

  let disposed = false;
  let paused = false;
  let ready = false;
  let dirty = true;
  let frameId = 0;
  let lastFrameTime = 0;

  function cancelFrame() {
    if (frameId !== 0) {
      cancelAnimationFrame(frameId);
      frameId = 0;
    }
  }

  function scheduleFrame() {
    if (disposed || paused || !ready || document.hidden || frameId !== 0) {
      return;
    }
    frameId = requestAnimationFrame(frame);
  }

  const resize = () => {
    if (disposed) {
      return;
    }
    const width = options.container.clientWidth || 1;
    const height = options.container.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    dirty = true;
    scheduleFrame();
  };

  function frame(now: number) {
    frameId = 0;
    if (disposed || paused || !ready || document.hidden) {
      return;
    }

    const dt = lastFrameTime === 0 ? 0 : Math.min(Math.max((now - lastFrameTime) / 1000, 0), 0.1);
    lastFrameTime = now;

    const nextMotion = damp(motionCurrent, motionTarget, dampFactor(14, dt));
    const nextScroll = dampValue(scrollCurrent, scrollTarget, dampFactor(10, dt));
    const changed =
      dirty ||
      nextMotion.yaw !== motionCurrent.yaw ||
      nextMotion.pitch !== motionCurrent.pitch ||
      nextScroll !== scrollCurrent;

    motionCurrent = nextMotion;
    scrollCurrent = nextScroll;

    if (changed) {
      applyCamera();
      viewer.update();
      viewer.render();
      dirty = false;
    }

    const settling =
      !motionSettled(motionCurrent, motionTarget) ||
      Math.abs(scrollCurrent - scrollTarget) > 0.0005;

    if (settling || dirty) {
      scheduleFrame();
    } else {
      lastFrameTime = 0;
    }
  }

  const cleanup = async (): Promise<void> => {
    if (disposed) {
      return;
    }
    disposed = true;
    cancelFrame();
    window.removeEventListener("resize", resize);
    document.removeEventListener("visibilitychange", onVisibility);
    resizeObserver?.disconnect();
    renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
    await viewer.dispose();
    renderer.dispose();
    renderer.domElement.remove();
    options.container.replaceChildren();
  };

  const onVisibility = () => {
    if (document.hidden) {
      cancelFrame();
      lastFrameTime = 0;
      return;
    }
    scheduleFrame();
  };

  const onContextLost = (event: Event) => {
    event.preventDefault();
    options.onContextLost?.();
    void cleanup();
  };

  const resizeObserver =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => resize());

  try {
    resize();
    options.container.appendChild(renderer.domElement);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    resizeObserver?.observe(options.container);
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);

    await viewer.addSplatScene(options.splatUrl, {
      showLoadingUI: false,
      position: options.config.splat.position,
      rotation: options.config.splat.rotation,
      scale: [options.config.splat.scale, options.config.splat.scale, options.config.splat.scale],
      format: module.SceneFormat.Splat,
    });

    resize();
    viewer.update();
    viewer.render();
    ready = true;
    dirty = false;
  } catch (error) {
    await cleanup();
    throw error;
  }

  return {
    camera,
    renderer,
    setPaused: (value) => {
      paused = value;
      if (paused) {
        cancelFrame();
        lastFrameTime = 0;
      } else {
        scheduleFrame();
      }
    },
    setMotion: (yaw, pitch) => {
      motionTarget = { yaw, pitch };
      scheduleFrame();
    },
    setScroll: (progress) => {
      const reduced = prefersReducedMotion();
      scrollTarget = scrollTargetFor(progress, reduced);
      if (reduced) {
        scrollCurrent = 0;
      }
      dirty = true;
      scheduleFrame();
    },
    dispose: cleanup,
  };
}
