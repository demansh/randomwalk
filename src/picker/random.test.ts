import { describe, expect, it } from 'vitest';
import { mulberry32, weightedPick } from './random';

describe('mulberry32', () => {
  it('is deterministic for the same seed', () => {
    const first = mulberry32(42);
    const second = mulberry32(42);

    expect(Array.from({ length: 5 }, first)).toEqual(Array.from({ length: 5 }, second));
  });

  it('differs between seeds', () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it('produces values in [0, 1)', () => {
    const random = mulberry32(7);
    const values = Array.from({ length: 10_000 }, random);

    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
  });
});

describe('weightedPick', () => {
  const identity = (weight: number): number => weight;

  it('returns undefined for an empty list', () => {
    expect(weightedPick([], identity, () => 0.5)).toBeUndefined();
  });

  it('returns undefined when all weights are zero', () => {
    expect(weightedPick([0, 0], identity, () => 0.5)).toBeUndefined();
  });

  it.each([
    [0, 1],
    [0.24, 1],
    [0.25, 3],
    [0.999_999, 3],
  ])('maps random %d to item %d for weights 1 and 3', (value, expected) => {
    expect(weightedPick([1, 3], identity, () => value)).toBe(expected);
  });

  it('falls back to the last item when random returns the upper bound', () => {
    expect(weightedPick([1, 3], identity, () => 1)).toBe(3);
  });
});
