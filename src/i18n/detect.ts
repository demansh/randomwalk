import { isLanguage, type Language } from './messages';

export const DEFAULT_LANGUAGE: Language = 'en';

export function detectLanguage(saved: string | null, preferred: readonly string[]): Language {
  if (isLanguage(saved)) {
    return saved;
  }
  const primary = preferred[0]?.toLowerCase();
  return primary?.startsWith('ru') ? 'ru' : DEFAULT_LANGUAGE;
}
