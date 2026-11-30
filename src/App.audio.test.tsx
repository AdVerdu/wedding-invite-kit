import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { AUDIO_MUTED_STORAGE_KEY } from "./audio/preference";
import type { AudioEngine, AudioEngineOptions } from "./audio/types";
import type { Content, SupportedLanguage } from "./content/types";

const mocks = vi.hoisted(() => ({
  flags: { saveData: false },
}));

vi.mock("./audio/catalog", () => ({
  audioTracks: [{ id: "fixture", url: "/fixture.mp3", duration: 0, title: "Fixture", author: "" }],
}));

vi.mock("./audio/engine", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./audio/engine")>();
  return { ...actual, isAudioContextAvailable: () => true };
});
vi.mock("./scene/assets", () => ({ sceneAssets: {} }));
vi.mock("./scene/SplatScene", () => ({ default: () => null }));
vi.mock("./scene/gyro", () => ({ requestGyroPermission: vi.fn(async () => "denied") }));
vi.mock("./scene/motion", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./scene/motion")>();
  return {
    ...actual,
    hasFinePointer: () => true,
    prefersReducedMotion: () => true,
  };
});
vi.mock("./scene/capabilities", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./scene/capabilities")>();
  return {
    ...actual,
    isSaveDataEnabled: () => mocks.flags.saveData,
  };
});

const content: Content = {
  version: 1,
  couple: { names: ["Ana", "Luis"] },
  event: { date: "2027-06-12T17:00:00+02:00" },
  sections: [],
};

const makeEngine = (muted: boolean): AudioEngine => {
  let currentMuted = muted;
  return {
    start: vi.fn(async () => undefined),
    stop: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    setMuted: vi.fn((value: boolean) => {
      currentMuted = value;
    }),
    isMuted: () => currentMuted,
    isSupported: () => true,
    getStatus: () => "playing",
    dispose: vi.fn(),
  };
};

const renderApp = async (language: SupportedLanguage = "es") => {
  const createAudio = vi.fn((options: AudioEngineOptions) => makeEngine(options.muted ?? false));
  render(() => (
    <App
      loadContent={async () => ({ ok: true, value: { content, language } })}
      createAudio={createAudio}
    />
  ));
  const enter = await screen.findByRole("button", {
    name: language === "es" ? "Entrar" : "Enter",
  });
  return { createAudio, enter };
};

const engineFor = (createAudio: ReturnType<typeof vi.fn>): AudioEngine =>
  createAudio.mock.results[0]?.value as AudioEngine;

beforeEach(() => {
  mocks.flags.saveData = false;
  globalThis.localStorage.clear();
});

afterEach(() => {
  cleanup();
  globalThis.localStorage.clear();
  globalThis.history.replaceState(null, "", "/");
});

describe("App audio integration", () => {
  it("shows the control on welcome without creating audio", async () => {
    const { createAudio } = await renderApp();

    const mute = await screen.findByRole("button", { name: "Silenciar música" });
    expect(createAudio).not.toHaveBeenCalled();

    fireEvent.click(mute);

    expect(globalThis.localStorage.getItem(AUDIO_MUTED_STORAGE_KEY)).toBe("true");
    expect(screen.getByRole("button", { name: "Activar música" })).toBeTruthy();
    expect(createAudio).not.toHaveBeenCalled();
  });

  it("starts muted on Enter when muted on welcome", async () => {
    const { createAudio, enter } = await renderApp();

    fireEvent.click(await screen.findByRole("button", { name: "Silenciar música" }));
    fireEvent.click(enter);

    await screen.findByRole("button", { name: "Activar música" });
    expect(createAudio).toHaveBeenCalledTimes(1);
    expect(createAudio.mock.calls[0]?.[0]?.muted).toBe(true);
    expect(engineFor(createAudio).start).toHaveBeenCalledTimes(1);
  });

  it("starts unmuted on Enter after an explicit unmute on welcome", async () => {
    const { createAudio, enter } = await renderApp();

    fireEvent.click(await screen.findByRole("button", { name: "Silenciar música" }));
    fireEvent.click(screen.getByRole("button", { name: "Activar música" }));
    fireEvent.click(enter);

    await screen.findByRole("button", { name: "Silenciar música" });
    expect(createAudio.mock.calls[0]?.[0]?.muted).toBe(false);
    expect(engineFor(createAudio).start).toHaveBeenCalledTimes(1);
  });

  it("persists an explicit mute across reloads", async () => {
    const first = await renderApp();
    fireEvent.click(first.enter);
    const button = await screen.findByRole("button", { name: "Silenciar música" });

    fireEvent.click(button);

    expect(globalThis.localStorage.getItem(AUDIO_MUTED_STORAGE_KEY)).toBe("true");
    expect(engineFor(first.createAudio).setMuted).toHaveBeenCalledWith(true);
    expect(screen.getByRole("button", { name: "Activar música" })).toBeTruthy();

    cleanup();

    const second = await renderApp();
    fireEvent.click(second.enter);
    await screen.findByRole("button", { name: "Activar música" });

    expect(second.createAudio.mock.calls[0]?.[0]?.muted).toBe(true);
  });

  it("defaults to muted with saveData and allows an explicit unmute", async () => {
    mocks.flags.saveData = true;
    const { createAudio, enter } = await renderApp();
    fireEvent.click(enter);

    const button = await screen.findByRole("button", { name: "Activar música" });
    expect(createAudio.mock.calls[0]?.[0]?.muted).toBe(true);

    fireEvent.click(button);

    expect(globalThis.localStorage.getItem(AUDIO_MUTED_STORAGE_KEY)).toBe("false");
    expect(engineFor(createAudio).setMuted).toHaveBeenCalledWith(false);
    expect(screen.getByRole("button", { name: "Silenciar música" })).toBeTruthy();
  });

  it("updates the control labels with the invitation language", async () => {
    const { enter } = await renderApp("en");
    fireEvent.click(enter);

    const button = await screen.findByRole("button", { name: "Mute music" });
    fireEvent.click(button);

    expect(screen.getByRole("button", { name: "Unmute music" })).toBeTruthy();
  });
});
