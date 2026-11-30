import { describe, expect, it } from "vitest";
import { createShuffleState, drawFromShuffle, type ShuffleState, shuffledIndices } from "./shuffle";

const sequence = (values: readonly number[]): (() => number) => {
  let index = 0;
  return () => {
    const value = values[index % values.length] ?? 0;
    index += 1;
    return value;
  };
};

describe("shuffle bag", () => {
  it("covers every track once before repeating", () => {
    let state = createShuffleState(4, sequence([0.1, 0.8, 0.3, 0.6]));
    const drawn: number[] = [];
    for (let index = 0; index < 4; index += 1) {
      const result = drawFromShuffle(state, 4, sequence([0.2, 0.7, 0.4]));
      state = result.state;
      drawn.push(result.index);
    }

    expect([...drawn].sort()).toEqual([0, 1, 2, 3]);
    expect(new Set(drawn).size).toBe(4);
  });

  it("never repeats the last track across a bag boundary", () => {
    let state: ShuffleState = { remaining: [], last: 0 };
    for (let index = 0; index < 12; index += 1) {
      const result = drawFromShuffle(state, 3, sequence([0.999, 0.999, 0.999]));
      expect(result.index).not.toBe(state.last);
      state = result.state;
    }
  });

  it("preserves full coverage after a boundary adjustment", () => {
    let state: ShuffleState = { remaining: [], last: 0 };
    const firstBag: number[] = [];
    for (let index = 0; index < 3; index += 1) {
      const result = drawFromShuffle(state, 3, sequence([0.999, 0.999, 0.999]));
      firstBag.push(result.index);
      state = result.state;
    }

    expect(new Set(firstBag).size).toBe(3);
    expect(firstBag[0]).not.toBe(0);
  });

  it("supports a single-track bag and rejects an empty bag", () => {
    let state = createShuffleState(1);
    for (let index = 0; index < 3; index += 1) {
      const result = drawFromShuffle(state, 1);
      expect(result.index).toBe(0);
      state = result.state;
    }

    expect(() => drawFromShuffle(state, 0)).toThrow("at least one track");
  });

  it("clamps out-of-range random values", () => {
    expect(shuffledIndices(3, () => 1)).toHaveLength(3);
    expect(shuffledIndices(3, () => -1)).toHaveLength(3);
    expect(shuffledIndices(3, () => Number.NaN)).toHaveLength(3);
  });
});
