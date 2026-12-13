import { describe, expect, it } from 'vitest';
import { distanceMeters } from '../src/geo';

describe('geo module from scripts', () => {
  it('is importable without DOM globals', () => {
    // GIVEN a Node environment without window or document
    // WHEN using the geo module
    // THEN it works
    expect(typeof globalThis.window).toBe('undefined');
    expect(distanceMeters({ lat: 0, lon: 0 }, { lat: 0, lon: 0 })).toBe(0);
  });
});
