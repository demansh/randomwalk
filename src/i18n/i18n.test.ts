import { describe, expect, it, vi } from 'vitest';
import { createI18n, LANGUAGE_STORAGE_KEY, type LanguageStorage } from './i18n';

function memoryStorage(initial: Record<string, string> = {}): LanguageStorage & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

const throwingStorage: LanguageStorage = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
};

describe('createI18n', () => {
  it('detects the language from the browser and sets <html lang>', () => {
    // GIVEN a Russian browser and no saved choice
    const documentElement = { lang: '' };

    // WHEN creating the i18n instance
    const i18n = createI18n({
      storage: memoryStorage(),
      preferredLanguages: ['ru-RU'],
      documentElement,
    });

    // THEN Russian is active everywhere
    expect(i18n.language).toBe('ru');
    expect(documentElement.lang).toBe('ru');
    expect(i18n.t('start.button')).toBe('Старт');
  });

  it('restores the saved choice', () => {
    const i18n = createI18n({
      storage: memoryStorage({ [LANGUAGE_STORAGE_KEY]: 'en' }),
      preferredLanguages: ['ru-RU'],
      documentElement: { lang: '' },
    });

    expect(i18n.language).toBe('en');
  });

  it('switches language, saves it, updates <html lang> and notifies subscribers', () => {
    // GIVEN an English instance with a subscriber
    const storage = memoryStorage();
    const documentElement = { lang: '' };
    const i18n = createI18n({ storage, preferredLanguages: ['en'], documentElement });
    const listener = vi.fn();
    i18n.subscribe(listener);

    // WHEN switching to Russian
    i18n.setLanguage('ru');

    // THEN everything follows the new language
    expect(i18n.language).toBe('ru');
    expect(i18n.t('arrived.walkTime', { minutes: 3 })).toBe('Прогулка заняла 3 мин');
    expect(storage.data[LANGUAGE_STORAGE_KEY]).toBe('ru');
    expect(documentElement.lang).toBe('ru');
    expect(listener).toHaveBeenCalledExactlyOnceWith('ru');
  });

  it('saves but does not notify when the language does not change', () => {
    const storage = memoryStorage();
    const i18n = createI18n({ storage, preferredLanguages: ['en'], documentElement: { lang: '' } });
    const listener = vi.fn();
    i18n.subscribe(listener);

    i18n.setLanguage('en');

    expect(listener).not.toHaveBeenCalled();
    expect(storage.data[LANGUAGE_STORAGE_KEY]).toBe('en');
  });

  it('stops notifying after unsubscribe', () => {
    const i18n = createI18n({
      storage: memoryStorage(),
      preferredLanguages: ['en'],
      documentElement: { lang: '' },
    });
    const listener = vi.fn();
    const unsubscribe = i18n.subscribe(listener);

    unsubscribe();
    i18n.setLanguage('ru');

    expect(listener).not.toHaveBeenCalled();
  });

  it('keeps working when storage is unavailable', () => {
    // GIVEN a storage that throws, as in some private browsing modes
    // WHEN creating the instance and switching language
    const i18n = createI18n({
      storage: throwingStorage,
      preferredLanguages: ['ru'],
      documentElement: { lang: '' },
    });
    i18n.setLanguage('en');

    // THEN detection and switching still work
    expect(i18n.language).toBe('en');
  });
});
