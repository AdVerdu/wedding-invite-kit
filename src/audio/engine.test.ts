import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAudioEngine } from "./engine";
import type { AudioTrack } from "./types";

type FakeParam = {
  value: number;
  setValueAtTime: ReturnType<typeof vi.fn>;
  linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  cancelScheduledValues: ReturnType<typeof vi.fn>;
};

type FakeGain = {
  gain: FakeParam;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
};

type FakeSource = {
  buffer: AudioBuffer | null;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
};

const tracks: AudioTrack[] = [
  { id: "a", url: "/a.mp3", duration: 10, title: "A", author: "X" },
  { id: "b", url: "/b.mp3", duration: 10, title: "B", author: "X" },
  { id: "c", url: "/c.mp3", duration: 10, title: "C", author: "X" },
  { id: "d", url: "/d.mp3", duration: 10, title: "D", author: "X" },
];

const durations = new Map(tracks.map((track) => [track.url, track.duration]));
const engines: Array<{ dispose: () => void }> = [];

const createFakeAudio = () => {
  const gains: FakeGain[] = [];
  const sources: FakeSource[] = [];
  const epoch = Date.now();
  const decodeAudioData = vi.fn(async (data: ArrayBuffer) => {
    const duration = (data as unknown as { duration: number }).duration;
    return { duration } as AudioBuffer;
  });
  const context = {
    get currentTime() {
      return (Date.now() - epoch) / 1000;
    },
    state: "running",
    destination: {},
    createGain: vi.fn((): FakeGain => {
      const gain: FakeGain = {
        gain: {
          value: 1,
          setValueAtTime: vi.fn((value: number) => {
            gain.gain.value = value;
          }),
          linearRampToValueAtTime: vi.fn((value: number) => {
            gain.gain.value = value;
          }),
          cancelScheduledValues: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      gains.push(gain);
      return gain;
    }),
    createBufferSource: vi.fn((): FakeSource => {
      const source: FakeSource = {
        buffer: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      sources.push(source);
      return source;
    }),
    decodeAudioData,
    suspend: vi.fn(async () => {
      context.state = "suspended";
    }),
    resume: vi.fn(async () => {
      context.state = "running";
    }),
    close: vi.fn(async () => {
      context.state = "closed";
    }),
  };

  return {
    context: context as unknown as AudioContext,
    raw: context,
    gains,
    sources,
    decodeAudioData,
  };
};

const createFetch = () =>
  vi.fn(async (url: string) => ({ duration: durations.get(url) ?? 10 }) as unknown as ArrayBuffer);

const createEngine = (overrides: Partial<Parameters<typeof createAudioEngine>[0]> = {}) => {
  const fake = createFakeAudio();
  const fetchAudio = createFetch();
  const logger = { warn: vi.fn() };
  const engine = createAudioEngine({
    tracks,
    createContext: () => fake.context,
    fetchAudio,
    logger,
    random: () => 0.999,
    ...overrides,
  });
  engines.push(engine);
  return { engine, fake, fetchAudio, logger };
};

const flush = async (): Promise<void> => {
  await vi.advanceTimersByTimeAsync(0);
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});

afterEach(() => {
  for (const engine of engines.splice(0)) {
    engine.dispose();
  }
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("ambient audio engine", () => {
  it("does no audio work before start", () => {
    const { engine, fake, fetchAudio } = createEngine();

    expect(engine.getStatus()).toBe("idle");
    expect(fake.context.createGain).not.toHaveBeenCalled();
    expect(fetchAudio).not.toHaveBeenCalled();
  });

  it("makes no request when started muted and starts after unmute", async () => {
    const { engine, fake, fetchAudio } = createEngine({ muted: true });

    await engine.start();
    expect(engine.getStatus()).toBe("idle");
    expect(fake.context.createGain).not.toHaveBeenCalled();
    expect(fetchAudio).not.toHaveBeenCalled();

    engine.setMuted(false);
    await flush();

    expect(fetchAudio).toHaveBeenCalledTimes(1);
    expect(fake.sources[0]?.start).toHaveBeenCalled();
    expect(engine.getStatus()).toBe("playing");
  });

  it("loads the first clip on start and schedules the next", async () => {
    const { engine, fake, fetchAudio } = createEngine();

    await engine.start();

    expect(fetchAudio).toHaveBeenCalledWith("/a.mp3", expect.any(AbortSignal));
    expect(fake.decodeAudioData).toHaveBeenCalledTimes(1);
    expect(fake.sources).toHaveLength(1);
    expect(fake.sources[0]?.start).toHaveBeenCalledWith(0);
    expect(fake.gains[1]?.gain.linearRampToValueAtTime).toHaveBeenCalledWith(1, 0.4);
    expect(engine.getStatus()).toBe("playing");
  });

  it("prefetches the next clip near the end and crossfades", async () => {
    const { engine, fake, fetchAudio } = createEngine();
    await engine.start();

    await vi.advanceTimersByTimeAsync(4500);
    expect(fetchAudio).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(4000);
    expect(fake.sources).toHaveLength(2);
    expect(fake.sources[1]?.start).toHaveBeenCalledWith(8.5);
    expect(fake.gains[2]?.gain.linearRampToValueAtTime).toHaveBeenCalledWith(1, 10);
    expect(fake.gains[1]?.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, 10);
    expect(engine.getStatus()).toBe("playing");
  });

  it("loops a single track without failing", async () => {
    const { engine, fetchAudio } = createEngine({ tracks: [tracks[0] as AudioTrack] });
    await engine.start();

    await vi.advanceTimersByTimeAsync(4500);
    expect(fetchAudio.mock.calls.map(([url]) => url)).toEqual(["/a.mp3", "/a.mp3"]);
    expect(engine.getStatus()).toBe("playing");
  });

  it("plays every track once before repeating without immediate repeats", async () => {
    const { engine, fetchAudio } = createEngine();
    await engine.start();
    await vi.advanceTimersByTimeAsync(35_000);

    const firstFour = fetchAudio.mock.calls.slice(0, 4).map(([url]) => url);
    expect(new Set(firstFour).size).toBe(4);
    for (let index = 1; index < firstFour.length; index += 1) {
      expect(firstFour[index]).not.toBe(firstFour[index - 1]);
    }
    expect(engine.getStatus()).toBe("playing");
  });

  it("pauses on hidden and resumes only when visible", async () => {
    const { engine, fake } = createEngine();
    await engine.start();

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));

    expect(fake.context.suspend).toHaveBeenCalled();
    expect(engine.getStatus()).toBe("paused");

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
    document.dispatchEvent(new Event("visibilitychange"));
    await flush();

    expect(fake.context.resume).toHaveBeenCalled();
    expect(engine.getStatus()).toBe("playing");
  });

  it("stays paused instead of failing when hidden during a transition load", async () => {
    const fetchAudio = vi.fn((url: string, signal: AbortSignal) => {
      if (url === "/a.mp3") {
        return Promise.resolve({ duration: 10 } as unknown as ArrayBuffer);
      }
      return new Promise<ArrayBuffer>((_, reject) => {
        signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
      });
    });
    const { engine } = createEngine({ fetchAudio });
    await engine.start();

    await vi.advanceTimersByTimeAsync(8500);

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
    await flush();

    expect(engine.getStatus()).toBe("paused");
    expect(engine.isSupported()).toBe(true);

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
  });

  it("does not resume a hidden tab after the guest mutes", async () => {
    const { engine, fake } = createEngine();
    await engine.start();
    fake.raw.resume.mockClear();
    engine.setMuted(true);
    await vi.advanceTimersByTimeAsync(250);

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
    document.dispatchEvent(new Event("visibilitychange"));
    await flush();

    expect(engine.getStatus()).toBe("paused");
    expect(fake.context.resume).not.toHaveBeenCalled();
  });

  it("stops requesting audio while muted", async () => {
    const { engine, fetchAudio } = createEngine();
    await engine.start();
    expect(fetchAudio).toHaveBeenCalledTimes(1);

    engine.setMuted(true);
    await vi.advanceTimersByTimeAsync(5000);

    expect(fetchAudio).toHaveBeenCalledTimes(1);
    expect(engine.getStatus()).toBe("paused");

    engine.setMuted(false);
    await flush();
    await vi.advanceTimersByTimeAsync(5000);

    expect(fetchAudio.mock.calls.length).toBeGreaterThan(1);
    expect(engine.getStatus()).toBe("playing");
  });

  it("degrades silently on decode failure and stays retryable", async () => {
    const fetchAudio = vi.fn(async () => {
      throw new Error("network");
    });
    const { engine, logger } = createEngine({ fetchAudio });

    await engine.start();

    expect(engine.getStatus()).toBe("unavailable");
    expect(engine.isSupported()).toBe(true);
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });

  it("reports unsupported when the context cannot be created", async () => {
    const fetchAudio = createFetch();
    const { engine } = createEngine({
      createContext: () => {
        throw new Error("no context");
      },
      fetchAudio,
    });

    await engine.start();

    expect(engine.isSupported()).toBe(false);
    expect(engine.getStatus()).toBe("unavailable");
    expect(fetchAudio).not.toHaveBeenCalled();
  });

  it("removes the visibility listener on dispose", async () => {
    const { engine, fake } = createEngine();
    await engine.start();
    engine.dispose();

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));

    expect(fake.context.suspend).not.toHaveBeenCalled();
  });
});
