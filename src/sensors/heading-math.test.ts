import { describe, expect, it } from 'vitest';
import { angleDiff, offsetPoint } from '../geo';
import {
  compassHeadingFromEuler,
  courseFromFixes,
  distanceTrend,
  selectMode,
  smoothHeading,
} from './heading-math';

describe('compassHeadingFromEuler', () => {
  it.each([
    [0, 0],
    [90, 270],
    [180, 180],
    [270, 90],
  ])('flat phone with alpha %d points to %d', (alpha, expected) => {
    expect(angleDiff(compassHeadingFromEuler(alpha, 0, 0), expected)).toBeLessThan(1e-6);
  });

  it.each([
    [0, 0],
    [90, 270],
  ])('upright phone with alpha %d points to %d', (alpha, expected) => {
    expect(angleDiff(compassHeadingFromEuler(alpha, 90, 0), expected)).toBeLessThan(1e-6);
  });

  it('agrees for tilted phones without roll', () => {
    expect(angleDiff(compassHeadingFromEuler(30, 45, 0), 330)).toBeLessThan(1e-6);
  });
});

describe('smoothHeading', () => {
  it('averages across north instead of going through south', () => {
    expect(angleDiff(smoothHeading(350, 10, 0.5), 0)).toBeLessThan(1e-6);
  });

  it('stays near north for noisy readings around 0', () => {
    let heading: number | null = null;
    for (const reading of [355, 5, 358, 2, 350, 10, 357, 3]) {
      heading = smoothHeading(heading, reading, 0.2);
      expect(angleDiff(heading, 0)).toBeLessThan(15);
    }
  });

  it('takes the first reading as is', () => {
    expect(smoothHeading(null, -10, 0.2)).toBe(350);
  });

  it('falls back to the new reading when vectors cancel out', () => {
    expect(smoothHeading(0, 180, 0.5)).toBe(180);
  });
});

describe('courseFromFixes', () => {
  const start = { lat: 40.18, lon: 44.51 };

  it('returns the bearing for fixes at least 10 m apart', () => {
    expect(courseFromFixes(start, offsetPoint(start, 12, 90))).toBeCloseTo(90, 3);
  });

  it('returns null for fixes closer than 10 m', () => {
    expect(courseFromFixes(start, offsetPoint(start, 9, 90))).toBeNull();
  });
});

describe('selectMode', () => {
  it.each([
    [{ lastCompassAt: 8000, now: 10_000, speedMps: null }, 'compass'],
    [{ lastCompassAt: 7999, now: 10_000, speedMps: 0.7 }, 'gps-course'],
    [{ lastCompassAt: null, now: 10_000, speedMps: 0.7 }, 'gps-course'],
    [{ lastCompassAt: null, now: 10_000, speedMps: 0.69 }, 'hot-cold'],
    [{ lastCompassAt: null, now: 10_000, speedMps: null }, 'hot-cold'],
  ] as const)('%o → %s', (input, expected) => {
    expect(selectMode(input)).toBe(expected);
  });
});

describe('distanceTrend', () => {
  const samples = (...distances: number[]) =>
    distances.map((distanceM, index) => ({ timestamp: index * 5000, distanceM }));

  it.each([
    [samples(500, 495, 489), 'warmer'],
    [samples(500, 505, 511), 'colder'],
    [samples(500, 505, 510), 'same'],
    [samples(500), 'same'],
    [[], 'same'],
  ] as const)('%j → %s', (history, expected) => {
    expect(distanceTrend(history)).toBe(expected);
  });

  it('only looks at the last 20 seconds', () => {
    expect(distanceTrend(samples(900, 500, 500, 500, 500, 499))).toBe('same');
  });
});
