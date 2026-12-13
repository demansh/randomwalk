import { describe, expect, it } from 'vitest';
import { formatDistance } from './format';

const NBSP = ' ';

describe('formatDistance', () => {
  it.each([
    [0, '0 м', '0 m'],
    [9, '10 м', '10 m'],
    [850, '850 м', '850 m'],
    [995, '1.0 км', '1.0 km'],
    [1000, '1.0 км', '1.0 km'],
    [1049, '1.0 км', '1.0 km'],
    [1250, '1.3 км', '1.3 km'],
    [8000, '8.0 км', '8.0 km'],
  ])('formats %d m as "%s" / "%s"', (meters, ru, en) => {
    expect(formatDistance(meters, 'ru')).toBe(ru.replace(' ', NBSP));
    expect(formatDistance(meters, 'en')).toBe(en.replace(' ', NBSP));
  });

  it('clamps negative distances to zero', () => {
    expect(formatDistance(-5, 'en')).toBe(`0${NBSP}m`);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY])('rejects non-finite input %d', (meters) => {
    expect(() => formatDistance(meters, 'ru')).toThrow(RangeError);
  });
});
