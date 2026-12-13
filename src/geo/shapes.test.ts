import { describe, expect, it } from 'vitest';
import { centroid, nearestPointOnRing } from './shapes';

const SQUARE = [
  { lat: 40.0, lon: 44.0 },
  { lat: 40.0, lon: 44.002 },
  { lat: 40.002, lon: 44.002 },
  { lat: 40.002, lon: 44.0 },
];
const CLOSED_SQUARE = [...SQUARE, { lat: 40.0, lon: 44.0 }];

describe('centroid', () => {
  it('averages the vertices of an open ring', () => {
    const result = centroid(SQUARE);

    expect(result.lat).toBeCloseTo(40.001, 9);
    expect(result.lon).toBeCloseTo(44.001, 9);
  });

  it('ignores the duplicated closing vertex of a closed ring', () => {
    // GIVEN an OSM-style ring whose last vertex repeats the first
    // WHEN computing the centroid
    const result = centroid(CLOSED_SQUARE);

    // THEN the duplicate does not pull the centroid towards the first vertex
    expect(result.lat).toBeCloseTo(40.001, 9);
    expect(result.lon).toBeCloseTo(44.001, 9);
  });

  it('returns the point itself for a single vertex', () => {
    expect(centroid([{ lat: 40.1, lon: 44.5 }])).toEqual({ lat: 40.1, lon: 44.5 });
  });

  it('throws for an empty ring', () => {
    expect(() => centroid([])).toThrow(RangeError);
  });
});

describe('nearestPointOnRing', () => {
  it('returns the vertex closest to the target', () => {
    // GIVEN a target just outside the north-east corner
    const target = { lat: 40.0025, lon: 44.0025 };

    // WHEN looking for the nearest vertex
    // THEN the north-east corner is chosen
    expect(nearestPointOnRing(CLOSED_SQUARE, target)).toEqual({ lat: 40.002, lon: 44.002 });
  });

  it('returns the first vertex when it is the nearest', () => {
    expect(nearestPointOnRing(SQUARE, { lat: 39.99, lon: 43.99 })).toEqual({
      lat: 40.0,
      lon: 44.0,
    });
  });

  it('returns a copy, not the original vertex object', () => {
    const ring = [{ lat: 40.0, lon: 44.0 }];

    expect(nearestPointOnRing(ring, { lat: 41, lon: 45 })).not.toBe(ring[0]);
  });

  it('throws for an empty ring', () => {
    expect(() => nearestPointOnRing([], { lat: 40, lon: 44 })).toThrow(RangeError);
  });
});
