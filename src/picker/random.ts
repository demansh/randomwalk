export type RandomSource = () => number;

export function mulberry32(seed: number): RandomSource {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function weightedPick<T>(
  items: readonly T[],
  weightOf: (item: T) => number,
  random: RandomSource,
): T | undefined {
  const totalWeight = items.reduce((sum, item) => sum + weightOf(item), 0);
  if (items.length === 0 || totalWeight <= 0) {
    return undefined;
  }
  let remaining = random() * totalWeight;
  for (const item of items) {
    remaining -= weightOf(item);
    if (remaining < 0) {
      return item;
    }
  }
  return items[items.length - 1];
}
