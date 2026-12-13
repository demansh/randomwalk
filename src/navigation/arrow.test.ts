import { describe, expect, it } from 'vitest';
import { arrowAngle, nextRotation } from './arrow';

describe('arrowAngle', () => {
  it.each([
    [90, 0, 90],
    [10, 350, 20],
    [350, 10, 340],
    [0, 0, 0],
  ])('bearing %d with heading %d points at %d', (bearing, heading, expected) => {
    expect(arrowAngle(bearing, heading)).toBe(expected);
  });
});

describe('nextRotation', () => {
  it('turns through north by the short arc instead of spinning around', () => {
    expect(nextRotation(350, 10)).toBe(370);
    expect(nextRotation(370, 350)).toBe(350);
  });

  it('keeps accumulating over multiple turns', () => {
    expect(nextRotation(-710, 0)).toBe(-720);
  });
});
