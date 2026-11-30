import { describe, expect, it } from "vitest";
import {
  audioCatalog,
  audioTracks,
  fileNameOf,
  idFromFileName,
  resolveAudioCatalog,
  toAudioTrack,
} from "./catalog";

describe("audio catalog", () => {
  it("resolves every discovered track to its bundled URL", () => {
    const modules = {
      "../assets/audio/ambient-02.mp3": "/assets/ambient-02.mp3",
      "../assets/audio/ambient-01.mp3": "/assets/ambient-01.mp3",
    };

    const result = resolveAudioCatalog(modules);

    expect(result.tracks).toHaveLength(2);
    expect(result.tracks[0]).toEqual({
      id: "ambient-01",
      url: "/assets/ambient-01.mp3",
      duration: 0,
      title: "ambient-01",
      author: "",
    });
    expect(result.tracks.map((track) => track.id)).toEqual(["ambient-01", "ambient-02"]);
  });

  it("returns an empty catalog when no files are bundled", () => {
    expect(resolveAudioCatalog({})).toEqual({ tracks: [] });
  });

  it("normalizes paths and maps file names", () => {
    expect(fileNameOf("../assets/audio/ambient-01.mp3")).toBe("ambient-01.mp3");
    expect(fileNameOf("ambient-01.mp3")).toBe("ambient-01.mp3");
    expect(idFromFileName("ambient-01.mp3")).toBe("ambient-01");
    expect(toAudioTrack("x.mp3", "/x.mp3")).toEqual({
      id: "x",
      url: "/x.mp3",
      duration: 0,
      title: "x",
      author: "",
    });
  });

  it("bundles the optional audio files present in the checkout", () => {
    const files = Object.keys(import.meta.glob("../assets/audio/*.mp3"));
    const expectedIds = files
      .map((path) => idFromFileName(fileNameOf(path)))
      .sort((left, right) => left.localeCompare(right));
    expect(audioTracks.map((track) => track.id)).toEqual(expectedIds);
    for (const track of audioTracks) {
      expect(track.url).toBeTruthy();
    }
    expect(audioCatalog.tracks).toHaveLength(files.length);
  });
});
