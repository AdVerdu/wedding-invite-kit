export type AudioTrack = {
  readonly id: string;
  readonly url: string;
  readonly duration: number;
  readonly title: string;
  readonly author: string;
};

export type AudioStatus = "idle" | "loading" | "playing" | "paused" | "unavailable";

export type AudioEngine = {
  start: () => Promise<void>;
  stop: () => void;
  pause: () => void;
  resume: () => void;
  setMuted: (muted: boolean) => void;
  isMuted: () => boolean;
  isSupported: () => boolean;
  getStatus: () => AudioStatus;
  dispose: () => void;
};

export type AudioEngineOptions = {
  tracks: readonly AudioTrack[];
  muted?: boolean;
  createContext?: () => AudioContext;
  fetchAudio?: (url: string, signal: AbortSignal) => Promise<ArrayBuffer>;
  onStatusChange?: (status: AudioStatus) => void;
  logger?: Pick<Console, "warn">;
  random?: () => number;
};
