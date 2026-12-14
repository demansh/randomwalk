import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  isInCoverage,
  loadPoiDataset,
  parsePoiDataset,
  PoiDatasetError,
  type PoiDataset,
} from './dataset';

const REAL_JSON: unknown = JSON.parse(
  readFileSync(new URL('../../public/poi.json', import.meta.url), 'utf8'),
);

const VALID_ITEM: readonly unknown[] = [
  40.18,
  44.51,
  3,
  2,
  'Музей',
  'Museum',
  'Թանգարան',
  'n1',
  'museum',
];

const datasetWith = (overrides: Record<string, unknown>): Record<string, unknown> => ({
  version: 2,
  generatedAt: '2026-12-13T19:11:49Z',
  bbox: [40.1, 44.4, 40.3, 44.6],
  items: [VALID_ITEM],
  ...overrides,
});

const withItem = (index: number, value: unknown): Record<string, unknown> => {
  const item = [...VALID_ITEM];
  item[index] = value;
  return datasetWith({ items: [item] });
};

describe('parsePoiDataset', () => {
  it('parses the committed poi.json', () => {
    // GIVEN the dataset produced by the build script
    // WHEN parsing it
    const dataset = parsePoiDataset(REAL_JSON);

    // THEN every item is converted into a Poi
    expect(dataset.items.length).toBeGreaterThanOrEqual(300);
    expect(dataset.items[0]).toEqual({
      id: expect.stringMatching(/^n\d+$/) as unknown,
      lat: expect.any(Number) as unknown,
      lon: expect.any(Number) as unknown,
      category: expect.any(Number) as unknown,
      kind: expect.toBeOneOf([expect.any(String), null]) as unknown,
      score: expect.any(Number) as unknown,
      names: {
        ru: expect.toBeOneOf([expect.any(String), null]) as unknown,
        en: expect.toBeOneOf([expect.any(String), null]) as unknown,
        local: expect.toBeOneOf([expect.any(String), null]) as unknown,
      },
    });
  });

  it('maps tuple fields to named properties', () => {
    expect(parsePoiDataset(datasetWith({})).items).toEqual([
      {
        id: 'n1',
        lat: 40.18,
        lon: 44.51,
        category: 3,
        kind: 'museum',
        score: 2,
        names: { ru: 'Музей', en: 'Museum', local: 'Թանգարան' },
      },
    ]);
  });

  it.each([
    ['a non-object', [], /JSON object/],
    ['an unknown version', datasetWith({ version: 1 }), /unsupported version 1/],
    ['a missing generatedAt', datasetWith({ generatedAt: undefined }), /generatedAt/],
    ['an invalid generatedAt', datasetWith({ generatedAt: 'yesterday' }), /generatedAt/],
    ['non-array items', datasetWith({ items: {} }), /items must be an array/],
    ['a short bbox', datasetWith({ bbox: [1, 2, 3] }), /bbox must be/],
    ['a bbox with bad numbers', datasetWith({ bbox: [1, 2, 'x', 4] }), /invalid coordinates/],
    ['an inverted bbox', datasetWith({ bbox: [41, 44, 40, 45] }), /minimum exceeds/],
    ['a short tuple', datasetWith({ items: [[40, 44]] }), /items\[0\]: expected a tuple of 9/],
    ['an out-of-range latitude', withItem(0, 91), /items\[0\]: invalid coordinates/],
    ['an out-of-range longitude', withItem(1, -181), /items\[0\]: invalid coordinates/],
    ['an unknown category', withItem(2, 4), /unknown category 4/],
    ['the removed cafe category', withItem(2, 0), /unknown category 0/],
    ['a zero score', withItem(3, 0), /score must be an integer >= 1, got 0/],
    ['a fractional score', withItem(3, 1.5), /score must be/],
    ['a numeric name', withItem(4, 5), /names must be/],
    ['an empty name', withItem(6, ''), /names must be/],
    ['a malformed osm id', withItem(7, 'x1'), /invalid osm id "x1"/],
    ['an unknown kind', withItem(8, 'cafe'), /unknown kind "cafe"/],
    [
      'a duplicate osm id',
      datasetWith({ items: [VALID_ITEM, VALID_ITEM] }),
      /items\[1\]: duplicate osm id n1/,
    ],
  ])('rejects %s', (_case, json, message) => {
    expect(() => parsePoiDataset(json)).toThrow(PoiDatasetError);
    expect(() => parsePoiDataset(json)).toThrow(message);
  });
});

describe('loadPoiDataset', () => {
  const jsonResponse = (body: unknown, status = 200): Response =>
    new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

  it('fetches poi.json relative to the base URL', async () => {
    // GIVEN a server returning a valid dataset
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(datasetWith({})));

    // WHEN loading with the Pages base path
    const dataset = await loadPoiDataset(fetchFn, '/randomwalk/');

    // THEN the file is requested under that path and parsed
    expect(fetchFn).toHaveBeenCalledWith('/randomwalk/poi.json');
    expect(dataset.items).toHaveLength(1);
  });

  it('adds a missing trailing slash to the base URL', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(datasetWith({})));

    await loadPoiDataset(fetchFn, '/randomwalk');

    expect(fetchFn).toHaveBeenCalledWith('/randomwalk/poi.json');
  });

  it('uses the Vite base URL by default', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(datasetWith({})));

    await loadPoiDataset(fetchFn);

    expect(fetchFn).toHaveBeenCalledWith(`${import.meta.env.BASE_URL}poi.json`);
  });

  it('reports HTTP errors', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse('missing', 404));

    await expect(loadPoiDataset(fetchFn, '/')).rejects.toThrow(
      'failed to load /poi.json: HTTP 404',
    );
  });

  it('reports invalid JSON', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse('{'));

    await expect(loadPoiDataset(fetchFn, '/')).rejects.toThrow(/\/poi\.json is not valid JSON/);
  });

  it('reports invalid content', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ version: 9 }));

    await expect(loadPoiDataset(fetchFn, '/')).rejects.toThrow(PoiDatasetError);
  });
});

describe('isInCoverage', () => {
  const dataset: PoiDataset = parsePoiDataset(REAL_JSON);

  it('accepts the centre of Yerevan', () => {
    expect(isInCoverage({ lat: 40.1777, lon: 44.5126 }, dataset)).toBe(true);
  });

  it('rejects Gyumri', () => {
    expect(isInCoverage({ lat: 40.79, lon: 43.85 }, dataset)).toBe(false);
  });

  it('accepts a point just outside the bbox within the 1 km margin', () => {
    // GIVEN a point about 500 m north of the bbox
    const [, , maxLat] = dataset.bbox;
    const point = { lat: maxLat + 0.0045, lon: 44.5 };

    // WHEN checking coverage
    // THEN the margin keeps it inside
    expect(isInCoverage(point, dataset)).toBe(true);
    expect(isInCoverage({ lat: maxLat + 0.0135, lon: 44.5 }, dataset)).toBe(false);
  });
});
