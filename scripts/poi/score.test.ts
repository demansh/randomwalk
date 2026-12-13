import { describe, expect, it } from 'vitest';
import { score, scoreOf } from './score';
import { candidate } from './fixtures';

describe('scoreOf', () => {
  it.each([
    ['unnamed, no bonuses', { nameLocal: null }, 1],
    ['named', {}, 2],
    ['wikidata', { tags: { wikidata: 'Q1' } }, 5],
    ['wikipedia', { tags: { wikipedia: 'ru:X' } }, 5],
    ['wikidata and wikipedia count once', { tags: { wikidata: 'Q1', wikipedia: 'ru:X' } }, 5],
    ['heritage', { tags: { heritage: '2' } }, 4],
    ['unnamed mural', { nameLocal: null, tags: { artwork_type: 'mural' } }, 3],
    ['viewpoint', { tags: { tourism: 'viewpoint' } }, 3],
    [
      'everything',
      { tags: { wikidata: 'Q1', heritage: '2', artwork_type: 'mural', tourism: 'viewpoint' } },
      10,
    ],
  ])('%s', (_case, overrides, expected) => {
    expect(scoreOf(candidate(overrides))).toBe(expected);
  });
});

describe('score', () => {
  it('adds the score to the candidate', () => {
    expect(score(candidate())).toEqual({ ...candidate(), score: 2 });
  });
});
