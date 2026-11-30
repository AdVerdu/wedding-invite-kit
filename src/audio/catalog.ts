import type { AudioTrack } from "./types";

export type AudioModules = Readonly<Record<string, string>>;

export type ResolvedAudioCatalog = {
  tracks: AudioTrack[];
};

export function fileNameOf(path: string): string {
  const slash = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  return slash === -1 ? path : path.slice(slash + 1);
}

export function idFromFileName(file: string): string {
  return file.replace(/\.mp3$/i, "");
}

export function toAudioTrack(file: string, url: string): AudioTrack {
  const id = idFromFileName(file);
  return {
    id,
    url,
    duration: 0,
    title: id,
    author: "",
  };
}

export function resolveAudioCatalog(modules: AudioModules): ResolvedAudioCatalog {
  const tracks = Object.entries(modules)
    .map(([path, url]) => toAudioTrack(fileNameOf(path), url))
    .sort((left, right) => left.id.localeCompare(right.id));

  return { tracks };
}

const audioModules = import.meta.glob("../assets/audio/*.mp3", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

export const audioCatalog = resolveAudioCatalog(audioModules);
export const audioTracks = audioCatalog.tracks;
