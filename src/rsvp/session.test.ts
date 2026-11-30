import { describe, expect, it, vi } from "vitest";
import { appendRsvpName, RSVP_NAMES_STORAGE_KEY, type RsvpStorage, readRsvpNames } from "./session";

const createStorage = (initial?: string) => {
  let value = initial ?? null;
  return {
    getItem: vi.fn((key: string) => (key === RSVP_NAMES_STORAGE_KEY ? value : null)),
    setItem: vi.fn((key: string, next: string) => {
      if (key === RSVP_NAMES_STORAGE_KEY) {
        value = next;
      }
    }),
    current: () => value,
  } satisfies RsvpStorage & { current: () => string | null };
};

const throwingStorage = (): RsvpStorage => ({
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
});

describe("RSVP session names", () => {
  it("reads a valid string array without deduplicating", () => {
    const storage = createStorage(JSON.stringify(["Alex", "Sam", "Alex"]));

    expect(readRsvpNames(storage)).toEqual(["Alex", "Sam", "Alex"]);
  });

  it("ignores malformed or non-array data", () => {
    expect(readRsvpNames(createStorage("{"))).toEqual([]);
    expect(readRsvpNames(createStorage(JSON.stringify({ name: "Alex" })))).toEqual([]);
    expect(readRsvpNames(createStorage(JSON.stringify([1, null, "Sam", " "])))).toEqual(["Sam"]);
    expect(readRsvpNames(null)).toEqual([]);
  });

  it("ignores storage exceptions", () => {
    expect(readRsvpNames(throwingStorage())).toEqual([]);
  });

  it("appends trimmed names in order and allows duplicates", () => {
    const storage = createStorage();

    expect(appendRsvpName(storage, " Alex ")).toEqual(["Alex"]);
    expect(appendRsvpName(storage, "Sam")).toEqual(["Alex", "Sam"]);
    expect(appendRsvpName(storage, "Alex")).toEqual(["Alex", "Sam", "Alex"]);
    expect(storage.current()).toBe(JSON.stringify(["Alex", "Sam", "Alex"]));
  });

  it("ignores empty names", () => {
    const storage = createStorage(JSON.stringify(["Alex"]));

    expect(appendRsvpName(storage, "  ")).toEqual(["Alex"]);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it("still returns the in-memory list when storage writes fail", () => {
    expect(appendRsvpName(throwingStorage(), "Alex")).toEqual(["Alex"]);
  });
});
