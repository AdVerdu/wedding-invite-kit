import { createEffect, createSignal, onCleanup, onMount } from "solid-js";
import { getSceneCapabilities, type SceneCapabilities } from "./capabilities";
import { parseSceneConfig } from "./config";
import { resolveMotionLimits, screenOrientationAngle } from "./motion";
import styles from "./SplatScene.module.css";
import { createSplatViewer, type SplatViewerHandle } from "./splat";
import type { SceneStatus } from "./status";
import { useSceneMotion } from "./useSceneMotion";

type SplatSceneProps = {
  splatUrl?: string;
  config?: unknown;
  active: boolean;
  gyroEnabled?: boolean;
  capabilities?: SceneCapabilities;
  scrollProgress?: () => number;
  onStatusChange?: (status: SceneStatus) => void;
};

export default function SplatScene(props: SplatSceneProps) {
  const [status, setStatus] = createSignal<SceneStatus>(props.splatUrl ? "loading" : "fallback");
  let container!: HTMLDivElement;
  let disposed = false;
  let handle: SplatViewerHandle | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let visibilityHandler: (() => void) | undefined;
  const visibleClass = styles.visible ?? "";

  const updateStatus = (next: SceneStatus) => {
    if (disposed) {
      return;
    }
    setStatus(next);
    props.onStatusChange?.(next);
  };

  const start = async () => {
    if (disposed || !props.splatUrl) {
      updateStatus("fallback");
      return;
    }

    const capabilities = props.capabilities ?? getSceneCapabilities();
    if (!capabilities.canRender3d) {
      updateStatus("fallback");
      return;
    }

    updateStatus("loading");

    try {
      const created = await createSplatViewer({
        container,
        splatUrl: props.splatUrl,
        config: parseSceneConfig(props.config),
        pixelRatioCap: capabilities.pixelRatioCap,
        renderScale: capabilities.renderScale,
        onContextLost: () => updateStatus("fallback"),
      });

      if (disposed) {
        await created.dispose();
        return;
      }

      handle = created;
      visibilityHandler = () => created.setPaused(document.hidden);
      document.addEventListener("visibilitychange", visibilityHandler);
      updateStatus("ready");
    } catch {
      updateStatus("fallback");
    }
  };

  onMount(() => {
    if (!props.splatUrl) {
      updateStatus("fallback");
      return;
    }
    timer = setTimeout(() => void start(), 0);
  });

  useSceneMotion({
    active: () => props.active && status() === "ready",
    gyroEnabled: () => props.gyroEnabled === true,
    limits: () =>
      resolveMotionLimits(parseSceneConfig(props.config).motion, screenOrientationAngle()),
    setMotion: (yaw, pitch) => handle?.setMotion(yaw, pitch),
  });

  createEffect(() => {
    if (status() !== "ready") {
      return;
    }
    handle?.setScroll(props.scrollProgress?.() ?? 0);
  });

  onCleanup(() => {
    disposed = true;
    if (timer !== undefined) {
      clearTimeout(timer);
    }
    if (visibilityHandler) {
      document.removeEventListener("visibilitychange", visibilityHandler);
    }
    void handle?.dispose();
  });

  return (
    <div
      ref={container}
      class={styles.scene}
      classList={{ [visibleClass]: props.active && status() === "ready" }}
      aria-hidden="true"
    />
  );
}
