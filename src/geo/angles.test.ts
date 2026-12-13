import { describe, expect, it } from 'vitest';
import { angleDiff, normalizeDegrees, signedAngle } from './angles';

describe('normalizeDegrees', () => {
  it.each([
    [0, 0],
    [-90, 270],
    [360, 0],
    [-360, 0],
    [725, 5],
    [359.5, 359.5],
  ])('normalizes %d to %d', (input, expected) => {
    expect(normalizeDegrees(input)).toBe(expected);
  });

  it('never returns 360 for tiny negative input', () => {
    // GIVEN an angle just below zero that rounds to 360 when shifted
    // WHEN normalizing
    const result = normalizeDegrees(-1e-15);

    // THEN it stays inside [0, 360)
    expect(result).toBeGreaterThanOrEqual(0);
    expect(result).toBeLessThan(360);
  });

  it('does not return negative zero', () => {
    expect(Object.is(normalizeDegrees(-0), 0)).toBe(true);
  });
});

describe('signedAngle', () => {
  it.each([
    [350, 10, 20],
    [10, 350, -20],
    [0, 180, 180],
    [180, 0, 180],
    [90, 90, 0],
    [0, 181, -179],
  ])('from %d to %d is %d', (from, to, expected) => {
    expect(signedAngle(from, to)).toBe(expected);
  });
});

describe('angleDiff', () => {
  it.each([
    [350, 10, 20],
    [10, 350, 20],
    [0, 180, 180],
    [45, 45, 0],
    [-30, 30, 60],
  ])('between %d and %d is %d', (a, b, expected) => {
    expect(angleDiff(a, b)).toBe(expected);
  });
});
