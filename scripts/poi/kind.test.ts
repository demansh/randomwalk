import { describe, expect, it } from 'vitest';
import { PoiCategory } from '../../src/poi';
import { kindOf } from './kind';

describe('kindOf', () => {
  it.each([
    [{ leisure: 'park' }, PoiCategory.Park, 'park'],
    [{ leisure: 'garden' }, PoiCategory.Park, 'garden'],
    [{ leisure: 'park', tourism: 'yes' }, PoiCategory.Park, 'park'],
    [{ amenity: 'fountain' }, PoiCategory.Art, 'fountain'],
    [{ tourism: 'artwork', artwork_type: 'fountain' }, PoiCategory.Art, 'fountain'],
    [{ tourism: 'gallery' }, PoiCategory.Art, 'gallery'],
    [{ amenity: 'arts_centre' }, PoiCategory.Art, 'gallery'],
    [{ tourism: 'artwork', artwork_type: 'mural' }, PoiCategory.Art, 'mural'],
    [{ tourism: 'artwork', artwork_type: 'mosaic' }, PoiCategory.Art, 'mural'],
    [{ tourism: 'artwork', artwork_type: 'statue' }, PoiCategory.Art, 'sculpture'],
    [{ tourism: 'artwork', artwork_type: 'bust' }, PoiCategory.Art, 'sculpture'],
    [{ tourism: 'artwork', memorial: 'statue' }, PoiCategory.Art, 'sculpture'],
    [{ tourism: 'artwork' }, PoiCategory.Art, null],
    [{ tourism: 'museum' }, PoiCategory.Landmark, 'museum'],
    [{ amenity: 'place_of_worship', religion: 'christian' }, PoiCategory.Landmark, 'church'],
    [{ amenity: 'place_of_worship', religion: 'muslim' }, PoiCategory.Landmark, 'mosque'],
    [{ amenity: 'place_of_worship', religion: 'jewish' }, PoiCategory.Landmark, 'synagogue'],
    [{ amenity: 'place_of_worship', religion: 'pastafarian' }, PoiCategory.Landmark, 'worship'],
    [{ amenity: 'place_of_worship' }, PoiCategory.Landmark, 'worship'],
    [{ amenity: 'theatre' }, PoiCategory.Landmark, 'theatre'],
    [{ amenity: 'cinema' }, PoiCategory.Landmark, 'cinema'],
    [{ amenity: 'marketplace' }, PoiCategory.Landmark, 'market'],
    [{ tourism: 'viewpoint' }, PoiCategory.Landmark, 'viewpoint'],
    [{ historic: 'memorial', memorial: 'bust' }, PoiCategory.Landmark, 'monument'],
    [{ historic: 'monument' }, PoiCategory.Landmark, 'monument'],
    [{ historic: 'ruins' }, PoiCategory.Landmark, 'historic_site'],
    [
      { historic: 'archaeological_site', tourism: 'attraction' },
      PoiCategory.Landmark,
      'historic_site',
    ],
    [{ tourism: 'museum', historic: 'building' }, PoiCategory.Landmark, 'museum'],
    [{ tourism: 'attraction', historic: 'tank' }, PoiCategory.Landmark, null],
    [{ building: 'yes', wikidata: 'Q1' }, PoiCategory.Landmark, null],
  ])('maps %o in category %d to %s', (tags, category, expected) => {
    expect(kindOf(tags, category)).toBe(expected);
  });
});
