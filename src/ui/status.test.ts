import { describe, expect, it } from 'vitest';
import { googleMapsUrl, navigationStatus, osmUrl, walkMinutes } from './status';

describe('navigationStatus', () => {
  it('shows only the mode when an arrow is available', () => {
    expect(navigationStatus('compass', 'warmer')).toEqual({
      modeKey: 'navigation.mode.compass',
      trendKey: null,
      hintKey: null,
    });
    expect(navigationStatus('gps-course', 'same').modeKey).toBe('navigation.mode.gps');
  });

  it.each([
    ['warmer', 'navigation.trend.warmer'],
    ['colder', 'navigation.trend.colder'],
    ['same', 'navigation.trend.steady'],
  ] as const)('shows the %s trend and a hint in hot-cold mode', (trend, key) => {
    expect(navigationStatus('hot-cold', trend)).toEqual({
      modeKey: 'navigation.mode.hotCold',
      trendKey: key,
      hintKey: 'navigation.hint.startWalking',
    });
  });
});

describe('walkMinutes', () => {
  it('rounds to whole minutes with a minimum of one', () => {
    expect(walkMinutes(0, 20_000)).toBe(1);
    expect(walkMinutes(0, 25 * 60_000 + 40_000)).toBe(26);
  });
});

describe('map links', () => {
  it.each([
    ['n123', 'https://www.openstreetmap.org/node/123'],
    ['w45', 'https://www.openstreetmap.org/way/45'],
    ['r6', 'https://www.openstreetmap.org/relation/6'],
  ])('links %s to OpenStreetMap', (id, url) => {
    expect(osmUrl(id)).toBe(url);
  });

  it('links coordinates to Google Maps', () => {
    expect(googleMapsUrl(40.18, 44.51)).toBe(
      'https://www.google.com/maps/search/?api=1&query=40.18,44.51',
    );
  });
});
