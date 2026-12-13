import { describe, expect, it } from 'vitest';
import { PoiCategory } from '../../src/poi';
import { compareOsmIds, dedupe } from './dedupe';
import { scored } from './fixtures';

const HERE = { lat: 40.18, lon: 44.51 };
const NEAR = { lat: 40.1803, lon: 44.51 };
const FAR = { lat: 40.181, lon: 44.51 };

const ids = (pois: { osmId: string }[]): string[] => pois.map((poi) => poi.osmId);

describe('dedupe', () => {
  it('keeps the higher score among same-name places closer than 50 m', () => {
    // GIVEN two cafes with the same name about 33 m apart
    const pois = [
      scored({ osmId: 'n1', point: HERE, score: 2 }),
      scored({ osmId: 'w2', point: NEAR, score: 5 }),
    ];

    // WHEN deduplicating
    // THEN only the higher-scored one remains
    expect(ids(dedupe(pois))).toEqual(['w2']);
  });

  it('keeps both when they are farther than 50 m apart', () => {
    const pois = [scored({ osmId: 'n1', point: HERE }), scored({ osmId: 'n2', point: FAR })];

    expect(ids(dedupe(pois))).toEqual(['n1', 'n2']);
  });

  it('keeps both when categories differ', () => {
    const pois = [
      scored({ osmId: 'n1', point: HERE }),
      scored({ osmId: 'n2', point: NEAR, category: PoiCategory.Landmark }),
    ];

    expect(ids(dedupe(pois))).toEqual(['n1', 'n2']);
  });

  it('keeps both when names differ', () => {
    const pois = [
      scored({ osmId: 'n1', point: HERE }),
      scored({ osmId: 'n2', point: NEAR, nameLocal: 'Other' }),
    ];

    expect(ids(dedupe(pois))).toEqual(['n1', 'n2']);
  });

  it('compares names ignoring case and surrounding spaces', () => {
    const pois = [
      scored({ osmId: 'n1', point: HERE, nameLocal: 'Cafe A' }),
      scored({ osmId: 'n2', point: NEAR, nameLocal: ' cafe a ' }),
    ];

    expect(ids(dedupe(pois))).toEqual(['n1']);
  });

  it('falls back to English and Russian names for the key', () => {
    const pois = [
      scored({ osmId: 'n1', point: HERE, nameLocal: null, nameEn: 'X' }),
      scored({ osmId: 'n2', point: NEAR, nameLocal: null, nameEn: 'X' }),
      scored({ osmId: 'n3', point: HERE, nameLocal: null, nameRu: 'Я' }),
      scored({ osmId: 'n4', point: NEAR, nameLocal: null, nameRu: 'Я' }),
    ];

    expect(ids(dedupe(pois))).toEqual(['n1', 'n3']);
  });

  it('breaks score ties by the smaller osm id', () => {
    const pois = [scored({ osmId: 'w5', point: HERE }), scored({ osmId: 'n9', point: NEAR })];

    expect(ids(dedupe(pois))).toEqual(['n9']);
  });

  it('never merges unnamed places', () => {
    const pois = [
      scored({ osmId: 'n1', point: HERE, nameLocal: null }),
      scored({ osmId: 'n2', point: HERE, nameLocal: null }),
    ];

    expect(ids(dedupe(pois))).toEqual(['n1', 'n2']);
  });

  it('returns places sorted by osm id', () => {
    const pois = [
      scored({ osmId: 'r1', point: HERE, nameLocal: 'a' }),
      scored({ osmId: 'n10', point: HERE, nameLocal: 'b' }),
      scored({ osmId: 'w3', point: HERE, nameLocal: 'c' }),
      scored({ osmId: 'n9', point: HERE, nameLocal: 'd' }),
    ];

    expect(ids(dedupe(pois))).toEqual(['n9', 'n10', 'w3', 'r1']);
  });
});

describe('compareOsmIds', () => {
  it('orders by type first, then by numeric id', () => {
    expect(compareOsmIds('n100', 'w1')).toBeLessThan(0);
    expect(compareOsmIds('r1', 'w100')).toBeGreaterThan(0);
    expect(compareOsmIds('n9', 'n10')).toBeLessThan(0);
    expect(compareOsmIds('n10', 'n10')).toBe(0);
  });
});
