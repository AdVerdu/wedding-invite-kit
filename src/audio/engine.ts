import { createShuffleState, drawFromShuffle } from "./shuffle";
import { AUDIO_TIMING } from "./spec";
import type { AudioEngine, AudioEngineOptions, AudioStatus, AudioTrack } from "./types";

type PreloadedTrack = {
  track: AudioTrack;
  buffer: AudioBuffer;
};

type ActiveTrack = PreloadedTrack & {
  source: AudioBufferSourceNode;
  gain: GainNode;
  endsAt: number;
  transitionAt: number;
};

type AudioContextConstructor = new () => AudioContext;

const audioContextConstructor = (): AudioContextConstructor | null => {
  if (typeof window === "undefined") {
    return null;
  }
  const scope = window as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return scope.AudioContext ?? scope.webkitAudioContext ?? null;
};

export const isAudioContextAvailable = (): boolean => audioContextConstructor() !== null;

const defaultFetchAudio = async (url: string, signal: AbortSignal): Promise<ArrayBuffer> => {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Audio request failed (${response.status}).`);
  }
  return response.arrayBuffer();
};

const isAbortError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "name" in error &&
  (error as { name?: unknown }).name === "AbortError";

const isDocumentHidden = (): boolean =>
  typeof document !== "undefined" && document.visibilityState === "hidden";

export function createAudioEngine(options: AudioEngineOptions): AudioEngine {
  const tracks = options.tracks;
  const random = options.random ?? Math.random;
  const fetchAudio = options.fetchAudio ?? defaultFetchAudio;
  const logger = options.logger ?? console;
  const createContext =
    options.createContext ??
    (() => {
      const Constructor = audioContextConstructor();
      if (!Constructor) {
        throw new Error("AudioContext is not available.");
      }
      return new Constructor();
    });

  let supported = tracks.length > 0 && Boolean(options.createContext || isAudioContextAvailable());
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let entered = false;
  let muted = options.muted ?? false;
  let disposed = false;
  let pausedByVisibility = false;
  let status: AudioStatus = supported ? "idle" : "unavailable";
  let warned = false;
  let current: ActiveTrack | null = null;
  let preloaded: PreloadedTrack | null = null;
  let preloadPromise: Promise<PreloadedTrack | null> | null = null;
  let starting: Promise<void> | null = null;
  let transitionTimer: ReturnType<typeof setTimeout> | null = null;
  let prefetchTimer: ReturnType<typeof setTimeout> | null = null;
  let muteTimer: ReturnType<typeof setTimeout> | null = null;
  let shuffleState = createShuffleState(tracks.length, random);
  const inflight = new Set<AbortController>();

  const setStatus = (next: AudioStatus): void => {
    if (status === next) {
      return;
    }
    status = next;
    options.onStatusChange?.(next);
  };

  const warn = (message: string, error?: unknown): void => {
    if (warned) {
      return;
    }
    warned = true;
    if (import.meta.env.DEV) {
      logger.warn(`[audio] ${message}`, error);
    }
  };

  const clearTransitionTimers = (): void => {
    if (transitionTimer !== null) {
      clearTimeout(transitionTimer);
      transitionTimer = null;
    }
    if (prefetchTimer !== null) {
      clearTimeout(prefetchTimer);
      prefetchTimer = null;
    }
  };

  const clearMuteTimer = (): void => {
    if (muteTimer !== null) {
      clearTimeout(muteTimer);
      muteTimer = null;
    }
  };

  const clearTimers = (): void => {
    clearTransitionTimers();
    clearMuteTimer();
  };

  const abortInflight = (): void => {
    for (const controller of inflight) {
      controller.abort();
    }
    inflight.clear();
  };

  const setMasterGain = (value: number, at: number, fadeSeconds = 0): void => {
    if (!master) {
      return;
    }
    const gain = master.gain;
    gain.cancelScheduledValues(at);
    gain.setValueAtTime(gain.value, at);
    if (fadeSeconds > 0) {
      gain.linearRampToValueAtTime(value, at + fadeSeconds);
    } else {
      gain.setValueAtTime(value, at);
    }
  };

  const stopNode = (node: ActiveTrack): void => {
    try {
      node.source.stop();
    } catch {
      return;
    }
  };

  const stopActive = (): void => {
    if (current) {
      stopNode(current);
      current = null;
    }
  };

  const markUnavailable = (error: unknown): void => {
    warn("Ambient audio is unavailable.", error);
    clearTimers();
    abortInflight();
    stopActive();
    preloaded = null;
    preloadPromise = null;
    setStatus("unavailable");
  };

  const ensureContext = (): AudioContext | null => {
    if (context) {
      return context;
    }
    if (!supported) {
      return null;
    }
    try {
      const next = createContext();
      if (!next) {
        throw new Error("AudioContext is not available.");
      }
      context = next;
      master = next.createGain();
      master.gain.value = AUDIO_TIMING.masterGain;
      master.connect(next.destination);
      return context;
    } catch (error) {
      supported = false;
      markUnavailable(error);
      return null;
    }
  };

  const loadBuffer = async (url: string, audioContext: AudioContext): Promise<AudioBuffer> => {
    const controller = new AbortController();
    inflight.add(controller);
    try {
      const data = await fetchAudio(url, controller.signal);
      if (controller.signal.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      const buffer = await audioContext.decodeAudioData(data);
      if (controller.signal.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      return buffer;
    } finally {
      inflight.delete(controller);
    }
  };

  const drawTrack = (): AudioTrack | null => {
    if (tracks.length === 0) {
      return null;
    }
    const draw = drawFromShuffle(shuffleState, tracks.length, random);
    shuffleState = draw.state;
    return tracks[draw.index] ?? null;
  };

  const ensurePreloaded = async (): Promise<PreloadedTrack | null> => {
    if (preloaded) {
      return preloaded;
    }
    if (preloadPromise) {
      return preloadPromise;
    }
    if (!context) {
      return null;
    }

    const track = drawTrack();
    if (!track) {
      return null;
    }
    const audioContext = context;
    preloadPromise = loadBuffer(track.url, audioContext)
      .then((buffer) => {
        const value = { track, buffer };
        if (!disposed && entered && !muted && !pausedByVisibility) {
          preloaded = value;
        }
        return value;
      })
      .catch((error: unknown) => {
        if (!isAbortError(error)) {
          warn("An ambient track could not be loaded.", error);
        }
        return null;
      })
      .finally(() => {
        preloadPromise = null;
      });

    return preloadPromise;
  };

  const startSource = (
    track: PreloadedTrack,
    startAt: number,
    fadeSeconds: number,
  ): ActiveTrack => {
    if (!context || !master) {
      throw new Error("AudioContext is not ready.");
    }
    const source = context.createBufferSource();
    source.buffer = track.buffer;
    const gain = context.createGain();
    const fade = Math.max(0.01, fadeSeconds);
    gain.gain.cancelScheduledValues(startAt);
    gain.gain.setValueAtTime(0, startAt);
    gain.gain.linearRampToValueAtTime(1, startAt + fade);
    source.connect(gain);
    gain.connect(master);
    source.start(startAt);

    const endsAt = startAt + track.buffer.duration;
    try {
      source.stop(endsAt + 0.05);
    } catch {
      source.disconnect();
    }
    const crossfade = Math.min(AUDIO_TIMING.crossfadeSeconds, track.buffer.duration / 3);

    return {
      ...track,
      source,
      gain,
      endsAt,
      transitionAt: endsAt - crossfade,
    };
  };

  const schedule = (): void => {
    clearTransitionTimers();
    if (!context || !current || !entered || muted || pausedByVisibility || disposed) {
      return;
    }

    const now = context.currentTime;
    const transitionAt = Math.max(now, current.transitionAt);
    if (!preloaded && !preloadPromise) {
      const prefetchAt = Math.max(now + 0.5, transitionAt - AUDIO_TIMING.prefetchLeadSeconds);
      if (prefetchAt > now) {
        prefetchTimer = setTimeout(
          () => {
            prefetchTimer = null;
            void ensurePreloaded();
          },
          (prefetchAt - now) * 1000,
        );
      } else {
        void ensurePreloaded();
      }
    }

    transitionTimer = setTimeout(
      () => {
        transitionTimer = null;
        void transition();
      },
      Math.max(0, transitionAt - now) * 1000,
    );
  };

  const transition = async (): Promise<void> => {
    if (!context || !current || !entered || muted || pausedByVisibility || disposed) {
      return;
    }

    const outgoing = current;
    let incoming = preloaded;
    preloaded = null;
    if (!incoming) {
      incoming = await ensurePreloaded();
      preloaded = null;
    }
    if (!incoming || !context || !entered || muted || pausedByVisibility || disposed) {
      if (!incoming && entered && !muted && !pausedByVisibility && !disposed) {
        markUnavailable(new Error("No ambient track could be loaded."));
      }
      return;
    }

    const now = context.currentTime;
    const remaining = Math.max(0, outgoing.endsAt - now);
    const crossfade = Math.min(AUDIO_TIMING.crossfadeSeconds, incoming.buffer.duration / 3);
    const fade = remaining > 0.01 ? Math.min(crossfade, remaining) : AUDIO_TIMING.fadeInSeconds;
    const node = startSource(incoming, now, fade);

    if (remaining > 0.01) {
      const gain = outgoing.gain.gain;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value, now);
      gain.linearRampToValueAtTime(0, now + fade);
      try {
        outgoing.source.stop(now + fade + 0.02);
      } catch {
        stopNode(outgoing);
      }
    } else {
      stopNode(outgoing);
    }

    current = node;
    setStatus("playing");
    schedule();
  };

  const playFirst = async (): Promise<void> => {
    if (!context) {
      return;
    }
    const track = drawTrack();
    if (!track) {
      markUnavailable(new Error("The ambient catalog is empty."));
      return;
    }
    const buffer = await loadBuffer(track.url, context);
    if (disposed || !entered || muted || pausedByVisibility) {
      return;
    }
    current = startSource({ track, buffer }, context.currentTime, AUDIO_TIMING.fadeInSeconds);
    setStatus("playing");
    schedule();
  };

  const begin = (): Promise<void> => {
    if (starting) {
      return starting;
    }
    starting = (async () => {
      if (disposed || !entered || muted || pausedByVisibility || !supported) {
        return;
      }
      const audioContext = ensureContext();
      if (!audioContext) {
        return;
      }
      setStatus("loading");
      try {
        await audioContext.resume();
        if (disposed || !entered || muted || pausedByVisibility) {
          return;
        }
        setMasterGain(AUDIO_TIMING.masterGain, audioContext.currentTime);
        await playFirst();
      } catch (error) {
        if (!isAbortError(error)) {
          markUnavailable(error);
        }
      } finally {
        starting = null;
      }
    })();
    return starting;
  };

  const pause = (): void => {
    if (!entered || muted || pausedByVisibility || disposed) {
      return;
    }
    pausedByVisibility = true;
    clearTransitionTimers();
    abortInflight();
    preloaded = null;
    preloadPromise = null;
    if (context) {
      if (current) {
        setMasterGain(0, context.currentTime);
      }
      void context.suspend().catch(() => undefined);
    }
    setStatus("paused");
  };

  const resume = async (): Promise<void> => {
    if (!entered || muted || !pausedByVisibility || disposed) {
      return;
    }
    pausedByVisibility = false;
    if (starting) {
      await starting;
    }
    if (!entered || muted || pausedByVisibility || disposed) {
      return;
    }
    if (!context) {
      await begin();
      return;
    }
    try {
      await context.resume();
      if (!entered || muted || pausedByVisibility || disposed) {
        return;
      }
      setMasterGain(AUDIO_TIMING.masterGain, context.currentTime);
      if (current) {
        setStatus("playing");
        schedule();
      } else {
        await begin();
      }
    } catch (error) {
      markUnavailable(error);
    }
  };

  const setMuted = (value: boolean): void => {
    if (muted === value) {
      return;
    }
    muted = value;

    if (muted) {
      clearTransitionTimers();
      abortInflight();
      if (context) {
        setMasterGain(0, context.currentTime, AUDIO_TIMING.muteFadeSeconds);
        setStatus(current ? "paused" : "idle");
        if (current) {
          clearMuteTimer();
          muteTimer = setTimeout(
            () => {
              muteTimer = null;
              if (muted && context && !disposed) {
                void context.suspend().catch(() => undefined);
              }
            },
            AUDIO_TIMING.muteFadeSeconds * 1000 + 50,
          );
        } else {
          void context.suspend().catch(() => undefined);
        }
      } else {
        setStatus("idle");
      }
      return;
    }

    clearMuteTimer();
    if (!entered || disposed) {
      setStatus("idle");
      return;
    }
    if (!context) {
      void begin();
      return;
    }

    void (async () => {
      if (starting) {
        await starting;
      }
      if (!entered || muted || pausedByVisibility || disposed || !context) {
        return;
      }
      try {
        await context.resume();
        if (!entered || muted || pausedByVisibility || disposed) {
          return;
        }
        setMasterGain(AUDIO_TIMING.masterGain, context.currentTime, AUDIO_TIMING.muteFadeSeconds);
        if (current) {
          setStatus("playing");
          schedule();
        } else {
          await begin();
        }
      } catch (error) {
        markUnavailable(error);
      }
    })();
  };

  const handleVisibility = (): void => {
    if (!entered || disposed) {
      return;
    }
    if (isDocumentHidden()) {
      pause();
    } else {
      void resume();
    }
  };

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleVisibility);
  }

  const start = async (): Promise<void> => {
    if (disposed || entered) {
      return;
    }
    entered = true;
    if (!supported) {
      setStatus("unavailable");
      return;
    }
    if (muted) {
      setStatus("idle");
      return;
    }
    await begin();
  };

  const stop = (): void => {
    entered = false;
    pausedByVisibility = false;
    clearTimers();
    abortInflight();
    stopActive();
    preloaded = null;
    preloadPromise = null;
    if (context) {
      setMasterGain(0, context.currentTime);
      void context.suspend().catch(() => undefined);
    }
    setStatus(supported ? "idle" : "unavailable");
  };

  const dispose = (): void => {
    if (disposed) {
      return;
    }
    disposed = true;
    entered = false;
    pausedByVisibility = false;
    clearTimers();
    abortInflight();
    stopActive();
    preloaded = null;
    preloadPromise = null;
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleVisibility);
    }
    if (context) {
      setMasterGain(0, context.currentTime);
      void context.close().catch(() => undefined);
      context = null;
      master = null;
    }
    setStatus("idle");
  };

  return {
    start,
    stop,
    pause,
    resume,
    setMuted,
    isMuted: () => muted,
    isSupported: () => supported,
    getStatus: () => status,
    dispose,
  };
}
