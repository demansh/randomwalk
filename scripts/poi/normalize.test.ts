import { describe, expect, it } from 'vitest';
import { centroid } from '../../src/geo';
import { PoiCategory } from '../../src/poi';
import { categorize, destinationPoint, normalize } from './normalize';
import { loadSample } from './fixtures';
import type { OverpassElement } from './types';

const sampleElement = (osmType: OverpassElement['type'], id: number): OverpassElement => {
  const element = loadSample().elements.find((item) => item.type === osmType && item.id === id);
  if (!element) {
    throw new Error(`Fixture has no ${osmType} ${String(id)}`);
  }
  return element;
};

describe('categorize', () => {
  it.each([
    [{ amenity: 'cafe' }, null],
    [{ leisure: 'park' }, PoiCategory.Park],
    [{ leisure: 'garden' }, PoiCategory.Park],
    [{ tourism: 'artwork' }, PoiCategory.Art],
    [{ tourism: 'gallery' }, PoiCategory.Art],
    [{ amenity: 'arts_centre' }, PoiCategory.Art],
    [{ amenity: 'fountain' }, PoiCategory.Art],
    [{ historic: 'memorial' }, PoiCategory.Landmark],
    [{ tourism: 'attraction' }, PoiCategory.Landmark],
    [{ tourism: 'viewpoint' }, PoiCategory.Landmark],
    [{ building: 'yes', wikidata: 'Q1' }, PoiCategory.Landmark],
    [{ tourism: 'museum' }, PoiCategory.Landmark],
    [{ amenity: 'place_of_worship' }, PoiCategory.Landmark],
    [{ amenity: 'theatre' }, PoiCategory.Landmark],
    [{ amenity: 'cinema' }, PoiCategory.Landmark],
    [{ amenity: 'marketplace' }, PoiCategory.Landmark],
    [{ amenity: 'cafe', historic: 'building' }, PoiCategory.Landmark],
    [{ leisure: 'park', historic: 'yes' }, PoiCategory.Park],
    [{ tourism: 'artwork', historic: 'memorial' }, PoiCategory.Art],
    [{ historic: 'boundary_stone' }, null],
    [{ historic: 'no' }, null],
    [{ building: 'yes' }, null],
    [{ building: 'yes', wikidata: 'Q1', office: 'company' }, null],
    [{ building: 'yes', wikidata: 'Q1', diplomatic: 'embassy' }, null],
    [{ building: 'yes', wikidata: 'Q1', amenity: 'embassy' }, null],
    [
      { building: 'yes', wikidata: 'Q1', diplomatic: 'embassy', historic: 'building' },
      PoiCategory.Landmark,
    ],
    [
      { building: 'yes', wikidata: 'Q1', office: 'government', tourism: 'attraction' },
      PoiCategory.Landmark,
    ],
    [{ leisure: 'playground' }, null],
  ])('maps %o to %s', (tags, expected) => {
    expect(categorize(tags)).toBe(expected);
  });
});

describe('destinationPoint', () => {
  it('uses the node itself', () => {
    expect(destinationPoint(sampleElement('node', 1), PoiCategory.Landmark)).toEqual({
      lat: 40.18,
      lon: 44.51,
    });
  });

  it('puts a park way on its contour, not at the centroid', () => {
    // GIVEN a park outline with a vertex close to its centroid
    const park = sampleElement('way', 5);

    // WHEN computing the destination
    const point = destinationPoint(park, PoiCategory.Park);

    // THEN it is the contour vertex nearest to the centroid
    expect(point).toEqual({ lat: 40.1815, lon: 44.511 });
    expect(park.type === 'way' && point).not.toEqual(
      centroid(park.type === 'way' ? park.geometry : []),
    );
  });

  it('puts a park relation on its outer ring, ignoring inner rings', () => {
    // GIVEN a park relation whose inner ring lies closer to the centroid than any outer vertex
    const park = sampleElement('relation', 11);

    // WHEN computing the destination
    const point = destinationPoint(park, PoiCategory.Park);

    // THEN the nearest outer vertex is chosen
    expect(point).toEqual({ lat: 40.1915, lon: 44.524 });
  });

  it('uses the centroid for non-park ways', () => {
    const point = destinationPoint(sampleElement('way', 10), PoiCategory.Landmark);

    expect(point?.lat).toBeCloseTo(40.187, 9);
    expect(point?.lon).toBeCloseTo(44.515, 9);
  });

  it('falls back to all members when a relation has no outer ways', () => {
    const relation: OverpassElement = {
      type: 'relation',
      id: 1,
      tags: {},
      members: [{ type: 'node', role: 'label', points: [{ lat: 40.1, lon: 44.5 }] }],
    };

    expect(destinationPoint(relation, PoiCategory.Landmark)).toEqual({ lat: 40.1, lon: 44.5 });
  });

  it('returns null without geometry', () => {
    expect(destinationPoint(sampleElement('way', 16), PoiCategory.Landmark)).toBeNull();
  });
});

describe('normalize', () => {
  it('builds a candidate with names and osm id', () => {
    expect(normalize(sampleElement('node', 15))).toEqual({
      osmId: 'n15',
      category: PoiCategory.Landmark,
      kind: null,
      point: { lat: 40.188, lon: 44.52 },
      nameRu: 'Старое кафе',
      nameEn: null,
      nameLocal: 'Old Cafe',
      tags: { amenity: 'cafe', historic: 'building', name: 'Old Cafe', 'name:ru': 'Старое кафе' },
    });
  });

  it('treats blank names as missing', () => {
    const element: OverpassElement = {
      type: 'node',
      id: 1,
      lat: 40,
      lon: 44,
      tags: { tourism: 'museum', name: '  ' },
    };

    expect(normalize(element)?.nameLocal).toBeNull();
  });

  it.each([
    ['uncategorized', 'node', 7],
    ['without geometry', 'way', 16],
  ] as const)('drops %s elements', (_case, osmType, id) => {
    expect(normalize(sampleElement(osmType, id))).toBeNull();
  });
});
