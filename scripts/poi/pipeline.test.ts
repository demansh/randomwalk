import { describe, expect, it } from 'vitest';
import { loadSample } from './fixtures';
import { buildPois } from './pipeline';

describe('buildPois', () => {
  it('turns the sample response into filtered, scored, deduplicated places', () => {
    // GIVEN the saved sample response
    // WHEN running the whole pipeline
    const pois = buildPois(loadSample());

    // THEN exclusions, cafes and duplicates are gone and the rest is sorted by osm id
    expect(pois.map(({ osmId, category, score }) => [osmId, category, score])).toEqual([
      ['n1', 3, 2],
      ['n8', 3, 7],
      ['n9', 3, 3],
      ['n15', 3, 2],
      ['w5', 1, 2],
      ['w6', 2, 3],
      ['w10', 3, 5],
      ['w21', 2, 5],
      ['r11', 1, 2],
    ]);
  });
});
