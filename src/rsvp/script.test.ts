import { describe, expect, it, vi } from "vitest";
import { ensureTallyScript, loadTallyEmbeds, TALLY_SCRIPT_URL } from "./script";

const makeScript = (): HTMLScriptElement => {
  const target = new EventTarget() as EventTarget & {
    src: string;
    async: boolean;
    dataset: Record<string, string>;
  };
  target.src = "";
  target.async = false;
  target.dataset = {};
  return target as unknown as HTMLScriptElement;
};

const makeDocument = (existing?: HTMLScriptElement) => {
  const appended: HTMLScriptElement[] = [];
  const doc = {
    querySelector: vi.fn(() => existing ?? null),
    createElement: vi.fn(() => makeScript()),
    head: {
      appendChild: vi.fn((element: HTMLScriptElement) => {
        appended.push(element);
        return element;
      }),
    },
    body: null,
  } as unknown as Document;
  return { doc, appended };
};

const makeWindow = (tally?: { loadEmbeds?: () => void }): Window =>
  ({ Tally: tally }) as unknown as Window;

describe("Tally script loader", () => {
  it("loads the script once and resolves true on load", async () => {
    const { doc, appended } = makeDocument();
    const win = makeWindow();

    const first = ensureTallyScript({ document: doc, window: win, timeoutMs: 50 });
    const second = ensureTallyScript({ document: doc, window: win, timeoutMs: 50 });

    expect(first).toBe(second);
    expect(appended).toHaveLength(1);
    expect(appended[0]?.src).toBe(TALLY_SCRIPT_URL);

    win.Tally = { loadEmbeds: vi.fn() };
    appended[0]?.dispatchEvent(new Event("load"));
    await expect(first).resolves.toBe(true);
  });

  it("resolves immediately when Tally is already present", async () => {
    const { doc, appended } = makeDocument();

    await expect(
      ensureTallyScript({
        document: doc,
        window: makeWindow({ loadEmbeds: vi.fn() }),
      }),
    ).resolves.toBe(true);
    expect(appended).toHaveLength(0);
  });

  it("resolves false when the script fails", async () => {
    const { doc, appended } = makeDocument();

    const pending = ensureTallyScript({
      document: doc,
      window: makeWindow(),
      timeoutMs: 50,
    });
    appended[0]?.dispatchEvent(new Event("error"));

    await expect(pending).resolves.toBe(false);
  });

  it("reuses an existing script element", async () => {
    const existing = makeScript();
    const { doc, appended } = makeDocument(existing);
    const win = makeWindow({ loadEmbeds: vi.fn() });

    const pending = ensureTallyScript({ document: doc, window: win, timeoutMs: 50 });
    expect(appended).toHaveLength(0);
    existing.dispatchEvent(new Event("load"));

    await expect(pending).resolves.toBe(true);
  });

  it("calls Tally.loadEmbeds safely", () => {
    const loadEmbeds = vi.fn();
    expect(loadTallyEmbeds(makeWindow({ loadEmbeds }))).toBe(true);
    expect(loadEmbeds).toHaveBeenCalledTimes(1);
    expect(loadTallyEmbeds(makeWindow())).toBe(false);
    expect(
      loadTallyEmbeds(
        makeWindow({
          loadEmbeds: () => {
            throw new Error("no");
          },
        }),
      ),
    ).toBe(false);
  });
});
