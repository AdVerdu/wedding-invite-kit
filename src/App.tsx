import { createEffect, createSignal, Match, onCleanup, onMount, Show, Switch } from "solid-js";
import styles from "./App.module.css";
import { audioTracks } from "./audio/catalog";
import { createAudioEngine, isAudioContextAvailable } from "./audio/engine";
import { readMutedPreference, resolveInitialMuted, writeMutedPreference } from "./audio/preference";
import type { AudioEngine, AudioEngineOptions } from "./audio/types";
import { normalizeLanguage } from "./content/languages";
import type { Content, SupportedLanguage } from "./content/types";
import { sceneAssets } from "./scene/assets";
import { isSaveDataEnabled } from "./scene/capabilities";
import { requestGyroPermission } from "./scene/gyro";
import { hasFinePointer, prefersReducedMotion } from "./scene/motion";
import SceneLayer from "./scene/SceneLayer";
import type { SceneStatus } from "./scene/status";
import {
  type LoaderErrorCode,
  type LoaderResult,
  type LoadSecureContentOptions,
  loadSecureContent,
} from "./secure/loader";
import AudioControl from "./ui/AudioControl";
import BootScreen from "./ui/BootScreen";
import ErrorScreen from "./ui/ErrorScreen";
import Invitation from "./ui/Invitation";
import { getUiStrings } from "./ui/strings";
import WelcomeGate from "./ui/WelcomeGate";

type AppState =
  | { phase: "loading" }
  | { phase: "error"; code: LoaderErrorCode }
  | { phase: "welcome"; content: Content; language: SupportedLanguage }
  | { phase: "entered"; content: Content; language: SupportedLanguage };

export type AppProps = {
  loadContent?: (options?: LoadSecureContentOptions) => Promise<LoaderResult>;
  createAudio?: (options: AudioEngineOptions) => AudioEngine;
};

const safeLocalStorage = (): Pick<Storage, "getItem" | "setItem"> | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

const requestedLanguageFromUrl = (): string | null => {
  if (typeof globalThis.location === "undefined") {
    return null;
  }
  return new URLSearchParams(globalThis.location.search).get("lang");
};

export default function App(props: AppProps = {}) {
  const requestedLanguage = normalizeLanguage(requestedLanguageFromUrl());
  const loadContent = props.loadContent ?? loadSecureContent;
  const createAudio = props.createAudio ?? createAudioEngine;
  const storage = safeLocalStorage();
  const [state, setState] = createSignal<AppState>({ phase: "loading" });
  const [sceneStatus, setSceneStatus] = createSignal<SceneStatus>("loading");
  const [gyroEnabled, setGyroEnabled] = createSignal(false);
  const [scrollProgress, setScrollProgress] = createSignal(0);
  const [audioMuted, setAudioMuted] = createSignal(
    resolveInitialMuted(readMutedPreference(storage), isSaveDataEnabled()),
  );
  const [audioSupported, setAudioSupported] = createSignal(
    isAudioContextAvailable() && audioTracks.length > 0,
  );
  let cancelled = false;
  let gyroRequested = false;
  let loadId = 0;
  let audio: AudioEngine | null = null;

  const language = (): SupportedLanguage => {
    const current = state();
    if (current.phase === "welcome" || current.phase === "entered") {
      return current.language;
    }
    return requestedLanguage;
  };

  const strings = () => getUiStrings(language());

  const scrollTracking = () =>
    sceneAssets.splat !== undefined && sceneStatus() === "ready" && !prefersReducedMotion();

  const contentState = () => {
    const current = state();
    return current.phase === "welcome" || current.phase === "entered" ? current : null;
  };

  const welcome = () => {
    const current = state();
    return current.phase === "welcome" ? current : null;
  };

  const entered = () => {
    const current = state();
    return current.phase === "entered" ? current : null;
  };

  const error = () => {
    const current = state();
    return current.phase === "error" ? current : null;
  };

  const load = async () => {
    const currentLoad = ++loadId;
    setState({ phase: "loading" });

    let result: LoaderResult;
    try {
      result = await loadContent({ language: requestedLanguage });
    } catch {
      if (!cancelled && currentLoad === loadId) {
        setState({ phase: "error", code: "content_unavailable" });
      }
      return;
    }

    if (cancelled || currentLoad !== loadId) {
      return;
    }

    if (result.ok) {
      setState({
        phase: "welcome",
        content: result.value.content,
        language: result.value.language,
      });
      return;
    }

    setState({ phase: "error", code: result.errors[0]?.code ?? "content_unavailable" });
  };

  const startAudio = () => {
    if (audio) {
      return;
    }
    const engine = createAudio({
      tracks: audioTracks,
      muted: audioMuted(),
      onStatusChange: () => setAudioSupported(engine.isSupported()),
    });
    audio = engine;
    setAudioSupported(engine.isSupported());
    void engine.start();
  };

  const toggleAudio = () => {
    const next = !audioMuted();
    setAudioMuted(next);
    writeMutedPreference(storage, next);
    audio?.setMuted(next);
  };

  const enter = () => {
    const current = state();
    if (current.phase !== "welcome") {
      return;
    }

    if (
      !gyroRequested &&
      sceneAssets.splat !== undefined &&
      sceneStatus() !== "fallback" &&
      !prefersReducedMotion() &&
      !hasFinePointer()
    ) {
      gyroRequested = true;
      void requestGyroPermission().then((permission) => {
        if (!cancelled && permission === "granted") {
          setGyroEnabled(true);
        }
      });
    }

    startAudio();

    setState({
      phase: "entered",
      content: current.content,
      language: current.language,
    });
  };

  onMount(() => {
    void load();
  });

  onCleanup(() => {
    cancelled = true;
    audio?.dispose();
    audio = null;
  });

  createEffect(() => {
    if (typeof document === "undefined") {
      return;
    }
    document.documentElement.lang = language();
    document.title = strings().kicker;
  });

  return (
    <Switch>
      <Match when={state().phase === "loading"}>
        <BootScreen message={strings().loading} />
      </Match>

      <Match when={error()}>
        {(current) => (
          <ErrorScreen
            message={
              current().code === "unauthorized" ? strings().unauthorized : strings().unavailable
            }
            retry={current().code === "unauthorized" ? undefined : strings().retry}
            onRetry={current().code === "unauthorized" ? undefined : () => void load()}
          />
        )}
      </Match>

      <Match when={contentState()}>
        {(current) => (
          <div class={styles.app}>
            <SceneLayer
              image={sceneAssets.image}
              splatUrl={sceneAssets.splat}
              config={sceneAssets.config}
              active={entered() !== null}
              gyroEnabled={gyroEnabled()}
              scrollProgress={scrollProgress}
              onStatusChange={(status) => setSceneStatus(status)}
            />
            <Show
              when={welcome()}
              fallback={
                <Invitation
                  content={current().content}
                  language={current().language}
                  label={getUiStrings(current().language).kicker}
                  scrollTracking={scrollTracking()}
                  onScrollProgress={setScrollProgress}
                />
              }
            >
              {(welcomeState) => (
                <WelcomeGate
                  content={welcomeState().content}
                  language={welcomeState().language}
                  strings={getUiStrings(welcomeState().language)}
                  sceneStatus={sceneStatus()}
                  onEnter={enter}
                />
              )}
            </Show>
            <Show when={contentState()}>
              {(activeState) => (
                <AudioControl
                  language={activeState().language}
                  muted={audioMuted()}
                  supported={audioSupported()}
                  onToggle={toggleAudio}
                />
              )}
            </Show>
          </div>
        )}
      </Match>
    </Switch>
  );
}
