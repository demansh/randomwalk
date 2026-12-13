import { detectLanguage } from './detect';
import type { Language, MessageKey, TranslateArgs } from './messages';
import { translate } from './translate';

export const LANGUAGE_STORAGE_KEY = 'rw.lang';

export type LanguageStorage = Pick<Storage, 'getItem' | 'setItem'>;

export type I18nDependencies = {
  storage: LanguageStorage;
  preferredLanguages: readonly string[];
  documentElement: { lang: string };
};

export type LanguageListener = (lang: Language) => void;

export type I18n = {
  readonly language: Language;
  t: <Key extends MessageKey>(key: Key, ...args: TranslateArgs<Key>) => string;
  setLanguage: (lang: Language) => void;
  subscribe: (listener: LanguageListener) => () => void;
};

function readSaved(storage: LanguageStorage): string | null {
  try {
    return storage.getItem(LANGUAGE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function save(storage: LanguageStorage, lang: Language): void {
  try {
    storage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    return;
  }
}

export function createI18n({
  storage,
  preferredLanguages,
  documentElement,
}: I18nDependencies): I18n {
  let current = detectLanguage(readSaved(storage), preferredLanguages);
  const listeners = new Set<LanguageListener>();
  documentElement.lang = current;

  return {
    get language() {
      return current;
    },
    t: (key, ...args) => translate(current, key, ...args),
    setLanguage(lang) {
      save(storage, lang);
      if (lang === current) {
        return;
      }
      current = lang;
      documentElement.lang = lang;
      for (const listener of listeners) {
        listener(lang);
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
