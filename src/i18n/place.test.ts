import { describe, expect, it } from 'vitest';
import { PoiCategory, type PoiNames } from '../poi';
import { categoryLabel, placeName } from './place';

const poi = (names: Partial<PoiNames>, category: PoiCategory = PoiCategory.Cafe) => ({
  category,
  names: { ru: null, en: null, local: null, ...names },
});

describe('placeName', () => {
  it.each([
    ['ru name first', { ru: 'Кафе', en: 'Cafe', local: 'Սրճարան' }, 'Кафе'],
    ['then English', { en: 'Cafe', local: 'Սրճարան' }, 'Cafe'],
    ['then local', { local: 'Սրճարան' }, 'Սրճարան'],
  ])('in Russian uses %s', (_case, names, expected) => {
    expect(placeName(poi(names), 'ru')).toBe(expected);
  });

  it.each([
    ['English name first', { ru: 'Кафе', en: 'Cafe', local: 'Սրճարան' }, 'Cafe'],
    ['then local', { ru: 'Кафе', local: 'Սրճարան' }, 'Սրճարան'],
    ['then Russian', { ru: 'Кафе' }, 'Кафе'],
  ])('in English uses %s', (_case, names, expected) => {
    expect(placeName(poi(names), 'en')).toBe(expected);
  });

  it('falls back to a localized type when the place has no name', () => {
    // GIVEN an unnamed mural
    const mural = poi({}, PoiCategory.Art);

    // WHEN asking for its name
    // THEN the type is shown instead
    expect(placeName(mural, 'ru')).toBe('Мурал');
    expect(placeName(mural, 'en')).toBe('Mural');
  });

  it.each([PoiCategory.Cafe, PoiCategory.Park, PoiCategory.Landmark])(
    'has an unnamed label for category %d',
    (category) => {
      expect(placeName(poi({}, category), 'ru')).not.toBe('');
      expect(placeName(poi({}, category), 'en')).not.toBe('');
    },
  );
});

describe('categoryLabel', () => {
  it.each([
    [PoiCategory.Cafe, 'Кафе', 'Café'],
    [PoiCategory.Park, 'Парк', 'Park'],
    [PoiCategory.Art, 'Арт-объект', 'Artwork'],
    [PoiCategory.Landmark, 'Достопримечательность', 'Landmark'],
  ])('labels category %d', (category, ruLabel, enLabel) => {
    expect(categoryLabel(category, 'ru')).toBe(ruLabel);
    expect(categoryLabel(category, 'en')).toBe(enLabel);
  });
});
