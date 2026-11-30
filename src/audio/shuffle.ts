export type ShuffleState = {
  remaining: readonly number[];
  last: number | null;
};

export type ShuffleDraw = {
  state: ShuffleState;
  index: number;
};

const randomOffset = (maxExclusive: number, random: () => number): number => {
  if (maxExclusive <= 0) {
    return 0;
  }
  const value = random();
  const clamped = Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : 0;
  return Math.min(Math.floor(clamped * maxExclusive), maxExclusive - 1);
};

export function shuffledIndices(size: number, random: () => number = Math.random): number[] {
  const values = Array.from({ length: size }, (_, index) => index);
  for (let index = values.length - 1; index > 0; index -= 1) {
    const swapWith = randomOffset(index + 1, random);
    const current = values[index];
    const other = values[swapWith];
    if (current === undefined || other === undefined) {
      continue;
    }
    values[index] = other;
    values[swapWith] = current;
  }
  return values;
}

export function createShuffleState(size: number, random: () => number = Math.random): ShuffleState {
  return { remaining: shuffledIndices(size, random), last: null };
}

export function drawFromShuffle(
  state: ShuffleState,
  size: number,
  random: () => number = Math.random,
): ShuffleDraw {
  if (size <= 0) {
    throw new Error("Shuffle bag needs at least one track.");
  }

  let remaining = state.remaining.filter((index) => index >= 0 && index < size);
  if (remaining.length === 0) {
    remaining = shuffledIndices(size, random);
    if (size > 1 && remaining[0] === state.last) {
      const swapWith = 1 + randomOffset(size - 1, random);
      const first = remaining[0];
      const other = remaining[swapWith];
      if (first !== undefined && other !== undefined) {
        remaining[0] = other;
        remaining[swapWith] = first;
      }
    }
  }

  const index = remaining[0];
  if (index === undefined) {
    throw new Error("Shuffle bag could not produce a track.");
  }

  return {
    state: {
      remaining: remaining.slice(1),
      last: index,
    },
    index,
  };
}
