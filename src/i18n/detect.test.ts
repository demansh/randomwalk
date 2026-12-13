import { describe, expect, it } from 'vitest';
import { detectLanguage } from './detect';

describe('detectLanguage', () => {
  it.each([
    [['ru-RU'], 'ru'],
    [['ru'], 'ru'],
    [['RU-ru'], 'ru'],
    [['hy-AM', 'en'], 'en'],
    [['en-US', 'ru-RU'], 'en'],
    [[], 'en'],
  ])('maps navigator.languages %j to %s', (languages, expected) => {
    expect(detectLanguage(null, languages)).toBe(expected);
  });

  it('prefers the saved choice over browser languages', () => {
    expect(detectLanguage('en', ['ru-RU'])).toBe('en');
    expect(detectLanguage('ru', ['en-US'])).toBe('ru');
  });

  it('ignores an unknown saved value', () => {
    expect(detectLanguage('hy', ['ru-RU'])).toBe('ru');
  });
});
