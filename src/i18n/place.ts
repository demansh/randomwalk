import type { PoiCategory, PoiNames } from '../poi';
import type { Language } from './messages';
import { translate } from './translate';

export function categoryLabel(category: PoiCategory, lang: Language): string {
  return translate(lang, `category.${String(category)}` as `category.${PoiCategory}`);
}

export function placeName(poi: { names: PoiNames; category: PoiCategory }, lang: Language): string {
  const { ru, en, local } = poi.names;
  const name = lang === 'ru' ? (ru ?? en ?? local) : (en ?? local ?? ru);
  return name ?? translate(lang, `unnamed.${String(poi.category)}` as `unnamed.${PoiCategory}`);
}
