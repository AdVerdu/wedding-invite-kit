import { describe, expect, it } from "vitest";
import {
  clampProgress,
  headLookDirection,
  normalizeDirection,
  railOffset,
  resolveScrollDirection,
  scrollProgressFrom,
  scrollTargetFor,
  smoothstep,
} from "./scroll";

describe("scroll progress", () => {
  it("clamps progress to 0..1", () => {
    expect(clampProgress(-1)).toBe(0);
    expect(clampProgress(0.4)).toBe(0.4);
    expect(clampProgress(2)).toBe(1);
    expect(clampProgress(Number.NaN)).toBe(0);
  });

  it("maps scroll position to progress and handles no scroll range", () => {
    expect(scrollProgressFrom(0, 1000, 500)).toBe(0);
    expect(scrollProgressFrom(250, 1000, 500)).toBe(0.5);
    expect(scrollProgressFrom(700, 1000, 500)).toBe(1);
    expect(scrollProgressFrom(10, 500, 500)).toBe(0);
  });

  it("eases progress with smoothstep", () => {
    expect(smoothstep(0)).toBe(0);
    expect(smoothstep(0.5)).toBe(0.5);
    expect(smoothstep(1)).toBe(1);
  });

  it("disables scroll translation under reduced motion", () => {
    expect(scrollTargetFor(0.5, true)).toBe(0);
    expect(scrollTargetFor(0.5, false)).toBe(0.5);
  });
});

describe("scroll rail", () => {
  it("normalizes the initial camera to target direction", () => {
    expect(normalizeDirection([0, 0, 0], [0, 0, 2])).toEqual([0, 0, 1]);
    expect(normalizeDirection([1, 2, 3], [1, 2, 3])).toBeNull();
  });

  it("keeps the rail direction independent from the look direction", () => {
    const forward: [number, number, number] = [-0.724, 0, -0.69];
    expect(resolveScrollDirection(forward, null)).toEqual(forward);
    expect(resolveScrollDirection(forward, [-2.1, 0, -2])).toEqual([
      -0.7241379310344828, 0, -0.6896551724137931,
    ]);
    expect(resolveScrollDirection(forward, [0, 0, 0])).toEqual(forward);
  });

  it("moves along the fixed rail by distance and eased progress", () => {
    expect(railOffset([0, 0, 1], 2, 0)).toEqual([0, 0, 0]);
    expect(railOffset([0, 0, 1], 2, 0.5)).toEqual([0, 0, 1]);
    expect(railOffset([0, 0, 1], 2, 1)).toEqual([0, 0, 2]);
    expect(railOffset([1, 0, 0], 2, 1)).toEqual([2, 0, 0]);
    expect(railOffset([1, 0, 0], -2, 1)).toEqual([0, 0, 0]);
  });
});

describe("first-person look", () => {
  it("turns right and looks down for positive input", () => {
    expect(headLookDirection([0, 0, 1], 0, 0)).toEqual([0, 0, 1]);

    const right = headLookDirection([0, 0, 1], Math.PI / 2, 0);
    expect(right[0]).toBeCloseTo(-1);
    expect(right[1]).toBeCloseTo(0);
    expect(right[2]).toBeCloseTo(0);

    const down = headLookDirection([0, 0, 1], 0, Math.PI / 4);
    expect(down[1]).toBeCloseTo(-Math.sin(Math.PI / 4));
    expect(down[2]).toBeCloseTo(Math.cos(Math.PI / 4));
  });

  it("clamps pitch before it flips over", () => {
    const direction = headLookDirection([0, 0, 1], 0, 10);
    expect(direction[1]).toBeGreaterThan(-1);
    expect(direction[2]).toBeGreaterThan(0);
  });

  it("does not change the fixed rail direction when the look changes", () => {
    const forward: [number, number, number] = [0, 0, 1];
    const rail = railOffset(forward, 2, 0.5);
    const yawed = headLookDirection(forward, Math.PI / 2, 0);

    expect(rail).toEqual([0, 0, 1]);
    expect(yawed[0]).toBeCloseTo(-1);
  });
});
