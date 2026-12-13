import { describe, expect, it } from 'vitest';
import { PoiCategory, type PoiCategory as PoiCategoryValue } from '../../src/poi';
import { scored } from './fixtures';
import { MIN_TOTAL_POIS, serializeDataset, summarize, toDataset, validatePois } from './serialize';

const TIMESTAMP = '2026-12-13T19:11:49Z';

describe('toDataset', () => {
  it('rounds coordinates, computes bbox and keeps the data timestamp', () => {
    // GIVEN two places with long coordinates
    const pois = [
      scored({ osmId: 'n1', point: { lat: 40.1812345, lon: 44.5145678 }, nameRu: 'Р' }),
      scored({ osmId: 'w2', point: { lat: 40.17, lon: 44.52 }, category: PoiCategory.Park }),
    ];

    // WHEN building the dataset
    const dataset = toDataset(pois, TIMESTAMP);

    // THEN tuples follow the documented layout
    expect(dataset).toEqual({
      version: 1,
      generatedAt: TIMESTAMP,
      bbox: [40.17, 44.51457, 40.18123, 44.52],
      items: [
        [40.18123, 44.51457, 0, 1, 'Р', null, 'Name', 'n1'],
        [40.17, 44.52, 1, 1, null, null, 'Name', 'w2'],
      ],
    });
  });

  it('normalizes the timestamp to whole seconds in UTC', () => {
    expect(toDataset([scored()], '2026-12-13T19:11:49.123+00:00').generatedAt).toBe(TIMESTAMP);
  });

  it('refuses to build an empty dataset', () => {
    expect(() => toDataset([], TIMESTAMP)).toThrow(RangeError);
  });
});

describe('serializeDataset', () => {
  it('writes valid JSON with one item per line', () => {
    const dataset = toDataset(
      [scored({ osmId: 'n1' }), scored({ osmId: 'n2', nameLocal: 'Кафе "Ё"' })],
      TIMESTAMP,
    );

    const text = serializeDataset(dataset);

    expect(JSON.parse(text)).toEqual(dataset);
    expect(text.split('\n').filter((line) => line.startsWith('    ['))).toHaveLength(2);
    expect(text.endsWith('}\n')).toBe(true);
  });
});

describe('validatePois', () => {
  const many = (count: number, category: PoiCategoryValue) =>
    Array.from({ length: count }, (_, index) =>
      scored({ osmId: `n${String(index)}` as `n${number}`, category }),
    );

  it('accepts enough places in every category', () => {
    const pois = [
      PoiCategory.Cafe,
      PoiCategory.Park,
      PoiCategory.Art,
      PoiCategory.Landmark,
    ].flatMap((category) => many(MIN_TOTAL_POIS / 4, category));

    expect(validatePois(pois)).toEqual([]);
  });

  it('reports too few places and empty categories', () => {
    expect(validatePois(many(10, PoiCategory.Cafe))).toEqual([
      'Only 10 places, expected at least 300',
      'Category park has 0 places',
      'Category art has 0 places',
      'Category landmark has 0 places',
    ]);
  });

  it('reports a single empty category even when the total is large', () => {
    const pois = [
      ...many(300, PoiCategory.Cafe),
      ...many(1, PoiCategory.Park),
      ...many(1, PoiCategory.Art),
    ];

    expect(validatePois(pois)).toEqual(['Category landmark has 0 places']);
  });
});

describe('summarize', () => {
  it('reports counts per category, score distribution and sizes', () => {
    const dataset = toDataset(
      [
        scored({ osmId: 'n1', score: 2 }),
        scored({ osmId: 'n2', score: 2, category: PoiCategory.Art }),
        scored({ osmId: 'n3', score: 7, category: PoiCategory.Landmark }),
      ],
      TIMESTAMP,
    );

    expect(summarize(dataset, 2048, 512)).toBe(
      [
        'places: 3 (cafe=1 park=0 art=1 landmark=1)',
        'scores: 2:2 7:1',
        'size: 2.0 KB raw, 0.5 KB gzip',
        `data timestamp: ${TIMESTAMP}`,
      ].join('\n'),
    );
  });
});
