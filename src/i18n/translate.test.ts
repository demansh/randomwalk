import { describe, expect, it } from 'vitest';
import { en } from './en';
import { ru } from './ru';
import { translate } from './translate';

const placeholdersOf = (template: string): string[] =>
  [...template.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? '').sort();

describe('translate', () => {
  it('returns the message in the requested language', () => {
    expect(translate('ru', 'start.button')).toBe('Старт');
    expect(translate('en', 'start.button')).toBe('Start');
  });

  it('substitutes parameters', () => {
    // GIVEN a message with a placeholder
    // WHEN translating with a value
    // THEN the placeholder is replaced in both languages
    expect(translate('ru', 'arrived.walkTime', { minutes: 42 })).toBe('Прогулка заняла 42 мин');
    expect(translate('en', 'navigation.distanceLabel', { distance: '1.2 km' })).toBe(
      '1.2 km to go',
    );
  });

  it('keeps unknown placeholders when a value is missing at runtime', () => {
    const params = {} as { minutes: number };

    expect(translate('en', 'arrived.walkTime', params)).toBe('The walk took {minutes} min');
  });
});

describe('dictionaries', () => {
  it('have the same keys', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ru).sort());
  });

  it.each(Object.keys(ru) as (keyof typeof ru)[])('use the same placeholders for %s', (key) => {
    expect(placeholdersOf(en[key])).toEqual(placeholdersOf(ru[key]));
  });

  it('contain no empty messages', () => {
    const empty = [...Object.entries(ru), ...Object.entries(en)].filter(
      ([, message]) => message.trim() === '',
    );

    expect(empty).toEqual([]);
  });
});
