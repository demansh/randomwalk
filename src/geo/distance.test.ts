import { describe, expect, it } from 'vitest';
import { bearingDegrees, distanceMeters, isInBbox, isInRing, offsetPoint } from './distance';
import type { Bbox } from './types';

const REPUBLIC_SQUARE = { lat: 40.1777, lon: 44.5126 };
const CASCADE = { lat: 40.191, lon: 44.5153 };
const YEREVAN_BBOX: Bbox = [40.06, 44.36, 40.25, 44.62];

describe('distanceMeters', () => {
  it('matches the Republic Square to Cascade reference within 0.5%', () => {
    // GIVEN two reference points in Yerevan
    // WHEN measuring the distance
    const distance = distanceMeters(REPUBLIC_SQUARE, CASCADE);

    // THEN it is about 1.5 km
    expect(Math.abs(distance - 1500) / 1500).toBeLessThanOrEqual(0.005);
  });

  it('is symmetric', () => {
    expect(distanceMeters(CASCADE, REPUBLIC_SQUARE)).toBeCloseTo(
      distanceMeters(REPUBLIC_SQUARE, CASCADE),
      9,
    );
  });

  it('is zero for coincident points', () => {
    expect(distanceMeters(CASCADE, CASCADE)).toBe(0);
  });

  it('handles antipodal points without NaN', () => {
    // GIVEN points on opposite sides of the Earth
    // WHEN measuring the distance
    const distance = distanceMeters({ lat: 0, lon: 0 }, { lat: 0, lon: 180 });

    // THEN it is half the circumference
    expect(distance).toBeCloseTo(Math.PI * 6_371_008.8, 3);
  });
});

describe('bearingDegrees', () => {
  it('matches the Republic Square to Cascade reference of about 9 degrees', () => {
    expect(bearingDegrees(REPUBLIC_SQUARE, CASCADE)).toBeCloseTo(9, 0);
  });

  it.each([
    ['north', { lat: 40.2, lon: 44.5 }, 0],
    ['east', { lat: 40.1, lon: 44.6 }, 90],
    ['south', { lat: 40.0, lon: 44.5 }, 180],
    ['west', { lat: 40.1, lon: 44.4 }, 270],
  ])('points %s', (_direction, target, expected) => {
    expect(bearingDegrees({ lat: 40.1, lon: 44.5 }, target)).toBeCloseTo(expected, 0);
  });

  it('returns a finite value in [0, 360) for coincident points', () => {
    // GIVEN the same point as origin and target
    // WHEN computing the bearing
    const bearing = bearingDegrees(CASCADE, CASCADE);

    // THEN it is a valid angle, not NaN
    expect(Number.isFinite(bearing)).toBe(true);
    expect(bearing).toBeGreaterThanOrEqual(0);
    expect(bearing).toBeLessThan(360);
  });
});

describe('isInRing', () => {
  it.each([
    [1000, 2000, true],
    [1496, 1497, true],
    [1500, 2000, false],
    [500, 1400, false],
  ])('ring [%d, %d] contains Cascade: %s', (minMeters, maxMeters, expected) => {
    expect(isInRing(REPUBLIC_SQUARE, CASCADE, minMeters, maxMeters)).toBe(expected);
  });
});

describe('isInBbox', () => {
  it('contains a point inside the box', () => {
    expect(isInBbox(REPUBLIC_SQUARE, YEREVAN_BBOX)).toBe(true);
  });

  it('includes points exactly on the border', () => {
    expect(isInBbox({ lat: 40.06, lon: 44.62 }, YEREVAN_BBOX)).toBe(true);
  });

  it('excludes a point outside the box without margin', () => {
    expect(isInBbox({ lat: 40.255, lon: 44.5 }, YEREVAN_BBOX)).toBe(false);
  });

  it('includes a point outside the box when within the latitude margin', () => {
    // GIVEN a point about 556 m north of the box
    const point = { lat: 40.255, lon: 44.5 };

    // WHEN checking with 600 m and 500 m margins
    // THEN only the larger margin covers it
    expect(isInBbox(point, YEREVAN_BBOX, 600)).toBe(true);
    expect(isInBbox(point, YEREVAN_BBOX, 500)).toBe(false);
  });

  it('scales the longitude margin by latitude', () => {
    // GIVEN a point 0.005 degrees east of the box, about 425 m at this latitude
    const point = { lat: 40.15, lon: 44.625 };

    // WHEN checking with margins around that distance
    // THEN the margin is converted using the latitude-dependent scale
    expect(isInBbox(point, YEREVAN_BBOX, 450)).toBe(true);
    expect(isInBbox(point, YEREVAN_BBOX, 400)).toBe(false);
  });
});

describe('offsetPoint', () => {
  it.each([0, 45, 90, 180, 270, 333])('moves 5 m at bearing %d', (bearing) => {
    // GIVEN a start point in Yerevan
    // WHEN moving 5 m in a direction
    const moved = offsetPoint(REPUBLIC_SQUARE, 5, bearing);

    // THEN the new point is 5 m away in that direction
    expect(distanceMeters(REPUBLIC_SQUARE, moved)).toBeCloseTo(5, 6);
    expect(bearingDegrees(REPUBLIC_SQUARE, moved)).toBeCloseTo(bearing, 3);
  });

  it('round-trips the Republic Square to Cascade reference', () => {
    const distance = distanceMeters(REPUBLIC_SQUARE, CASCADE);
    const bearing = bearingDegrees(REPUBLIC_SQUARE, CASCADE);

    const moved = offsetPoint(REPUBLIC_SQUARE, distance, bearing);

    expect(moved.lat).toBeCloseTo(CASCADE.lat, 9);
    expect(moved.lon).toBeCloseTo(CASCADE.lon, 9);
  });

  it('returns the same point for zero distance', () => {
    const moved = offsetPoint(CASCADE, 0, 123);

    expect(moved.lat).toBeCloseTo(CASCADE.lat, 12);
    expect(moved.lon).toBeCloseTo(CASCADE.lon, 12);
  });

  it('wraps longitude across the antimeridian', () => {
    const moved = offsetPoint({ lat: 0, lon: 179.99999 }, 10, 90);

    expect(moved.lon).toBeLessThan(-179.9);
  });
});
