import { en } from './en';
import type { Language, MessageKey, Messages, TranslateArgs } from './messages';
import { ru } from './ru';

export const DICTIONARIES: Readonly<Record<Language, Messages>> = { ru, en };

const PLACEHOLDER = /\{(\w+)\}/g;

export function translate<Key extends MessageKey>(
  lang: Language,
  key: Key,
  ...[params]: TranslateArgs<Key>
): string {
  const template = DICTIONARIES[lang][key];
  if (!params) {
    return template;
  }
  const values: Readonly<Record<string, string | number>> = params;
  return template.replace(PLACEHOLDER, (placeholder, name: string) => {
    const value = values[name];
    return value === undefined ? placeholder : String(value);
  });
}
