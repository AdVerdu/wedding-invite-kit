export const AUDIO_BUDGET = {
  targetTotalBytes: 500_000,
  maxTotalBytes: 600_000,
  maxTrackBytes: 240_000,
} as const;

export const AUDIO_TIMING = {
  crossfadeSeconds: 1.5,
  fadeInSeconds: 0.4,
  prefetchLeadSeconds: 4,
  masterGain: 0.3,
  muteFadeSeconds: 0.15,
} as const;

export const AUDIO_TRACK_MIN = 1;
export const AUDIO_TRACK_MAX = 5;

export const AUDIO_ASSET_DIRECTORY = "src/assets/audio";
export const AUDIO_ASSET_GLOB = "../assets/audio/*.mp3";
export const AUDIO_PROVENANCE_FILE = "SOURCES.md";
