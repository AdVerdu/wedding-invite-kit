import { createEffect, createSignal, onCleanup } from "solid-js";
import SceneBackdrop from "../ui/SceneBackdrop";
import type { SceneCapabilities } from "./capabilities";
import { prefersReducedMotion } from "./motion";
import SplatScene from "./SplatScene";
import type { SceneStatus } from "./status";

type SceneLayerProps = {
  image?: string;
  splatUrl?: string;
  config?: unknown;
  active: boolean;
  gyroEnabled?: boolean;
  capabilities?: SceneCapabilities;
  scrollProgress?: () => number;
  onStatusChange?: (status: SceneStatus) => void;
};

type ImagePhase = "idle" | "fading" | "done";

const HANDOFF_MS = 600;

export default function SceneLayer(props: SceneLayerProps) {
  const [status, setStatus] = createSignal<SceneStatus>(props.splatUrl ? "loading" : "fallback");
  const [imagePhase, setImagePhase] = createSignal<ImagePhase>("idle");
  let handoffTimer: ReturnType<typeof setTimeout> | undefined;

  const clearHandoffTimer = () => {
    if (handoffTimer !== undefined) {
      clearTimeout(handoffTimer);
      handoffTimer = undefined;
    }
  };

  createEffect(() => {
    const handoff = props.active && status() === "ready";
    if (!handoff) {
      clearHandoffTimer();
      setImagePhase("idle");
      return;
    }
    if (imagePhase() !== "idle") {
      return;
    }
    if (prefersReducedMotion()) {
      setImagePhase("done");
      return;
    }
    setImagePhase("fading");
    handoffTimer = setTimeout(() => {
      handoffTimer = undefined;
      setImagePhase("done");
    }, HANDOFF_MS);
  });

  onCleanup(clearHandoffTimer);

  const handleStatus = (next: SceneStatus) => {
    setStatus(next);
    props.onStatusChange?.(next);
  };

  return (
    <>
      <SceneBackdrop
        image={props.image}
        faded={imagePhase() !== "idle"}
        unloaded={imagePhase() === "done"}
      />
      <SplatScene
        splatUrl={props.splatUrl}
        config={props.config}
        active={props.active}
        gyroEnabled={props.gyroEnabled}
        capabilities={props.capabilities}
        scrollProgress={props.scrollProgress}
        onStatusChange={handleStatus}
      />
    </>
  );
}
