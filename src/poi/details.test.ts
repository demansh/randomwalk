import { describe, expect, it, vi } from 'vitest';
import { PoiDatasetError } from './dataset';
import {
  articleFor,
  commonsFilePageUrl,
  commonsImageUrl,
  loadPoiDetails,
  parsePoiDetails,
  wikipediaUrl,
} from './details';

const validJson = {
  version: 1,
  items: {
    n1: {
      image: { file: 'Mother Armenia.jpg', credit: 'Jane, CC0' },
      ru: { title: 'Мать Армения', extract: 'Монумент.' },
    },
    w2: { en: { title: 'Nairi Cinema', extract: 'A cinema.' }, image: { file: 'N.jpg' } },
    x3: { ru: { title: 'Bad id', extract: 'x' } },
    n4: { ru: { title: '', extract: 'No title' }, image: { credit: 'no file' } },
    n5: 'not an object',
  },
};

describe('parsePoiDetails', () => {
  it('keeps valid entries and skips broken ones', () => {
    // GIVEN details with valid, partially valid and invalid entries
    // WHEN parsing
    const details = parsePoiDetails(validJson);

    // THEN only usable fields survive and a missing credit becomes null
    expect([...details.keys()]).toEqual(['n1', 'w2']);
    expect(details.get('n1')).toEqual(validJson.items.n1);
    expect(details.get('w2')).toEqual({
      en: { title: 'Nairi Cinema', extract: 'A cinema.' },
      image: { file: 'N.jpg', credit: null },
    });
  });

  it.each([
    ['a non-object', [], /JSON object/],
    ['an unknown version', { version: 2, items: {} }, /unsupported details version 2/],
    ['non-object items', { version: 1, items: [] }, /items must be an object/],
  ])('rejects %s', (_case, json, message) => {
    expect(() => parsePoiDetails(json)).toThrow(message);
  });
});

describe('loadPoiDetails', () => {
  it('fetches the file next to the app', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(new Response(JSON.stringify(validJson))));

    const details = await loadPoiDetails(fetchFn, '/randomwalk');

    expect(fetchFn).toHaveBeenCalledWith('/randomwalk/poi-details.json');
    expect(details.size).toBe(2);
  });

  it('fails on HTTP errors', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(new Response('', { status: 404 })));

    await expect(loadPoiDetails(fetchFn, '/')).rejects.toBeInstanceOf(PoiDatasetError);
  });
});

describe('articleFor', () => {
  const ru = { title: 'Р', extract: 'р' };
  const en = { title: 'E', extract: 'e' };

  it.each([
    [{ ru, en }, 'en', { language: 'en', article: en }],
    [{ ru, en }, 'ru', { language: 'ru', article: ru }],
    [{ ru }, 'en', { language: 'ru', article: ru }],
    [{ en }, 'ru', { language: 'en', article: en }],
    [{}, 'ru', null],
  ] as const)('picks %o for %s', (details, language, expected) => {
    expect(articleFor(details, language)).toEqual(expected);
  });
});

describe('wiki urls', () => {
  it('builds Commons and Wikipedia links with encoded titles', () => {
    expect(commonsImageUrl('Մայր Հայաստան.jpg', 320)).toBe(
      'https://commons.wikimedia.org/wiki/Special:FilePath/%D5%84%D5%A1%D5%B5%D6%80_%D5%80%D5%A1%D5%B5%D5%A1%D5%BD%D5%BF%D5%A1%D5%B6.jpg?width=320',
    );
    expect(commonsFilePageUrl('A & B?.jpg')).toBe(
      'https://commons.wikimedia.org/wiki/File:A_%26_B%3F.jpg',
    );
    expect(wikipediaUrl('ru', 'Наири (кинотеатр)')).toBe(
      'https://ru.wikipedia.org/wiki/%D0%9D%D0%B0%D0%B8%D1%80%D0%B8_(%D0%BA%D0%B8%D0%BD%D0%BE%D1%82%D0%B5%D0%B0%D1%82%D1%80)',
    );
  });
});
