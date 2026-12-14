import { readFileSync } from 'node:fs';
import { parseOverpassResponse } from './overpass';
import type { OsmTags, OverpassResponse, PoiCandidate, ScoredPoi } from './types';
import { PoiCategory } from '../../src/poi';

export const SAMPLE_RAW = readFileSync(
  new URL('./fixtures/overpass-sample.json', import.meta.url),
  'utf8',
);

export const loadSample = (): OverpassResponse => parseOverpassResponse(SAMPLE_RAW);

export function candidate(
  overrides: Partial<PoiCandidate> & { tags?: OsmTags } = {},
): PoiCandidate {
  return {
    osmId: 'n1',
    category: PoiCategory.Landmark,
    kind: null,
    point: { lat: 40.18, lon: 44.51 },
    nameRu: null,
    nameEn: null,
    nameLocal: 'Name',
    tags: {},
    ...overrides,
  };
}

export function scored(overrides: Partial<ScoredPoi> = {}): ScoredPoi {
  return { ...candidate(overrides), score: 1, ...overrides };
}
