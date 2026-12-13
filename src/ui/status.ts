import type { PlainMessageKey } from '../i18n';
import type { HeadingMode, Trend } from '../sensors';

export const MODE_LABELS: Readonly<Record<HeadingMode, PlainMessageKey>> = {
  compass: 'navigation.mode.compass',
  'gps-course': 'navigation.mode.gps',
  'hot-cold': 'navigation.mode.hotCold',
};

export const TREND_LABELS: Readonly<Record<Trend, PlainMessageKey>> = {
  warmer: 'navigation.trend.warmer',
  colder: 'navigation.trend.colder',
  same: 'navigation.trend.steady',
};

export type NavigationStatus = {
  modeKey: PlainMessageKey;
  trendKey: PlainMessageKey | null;
  hintKey: PlainMessageKey | null;
};

export function navigationStatus(mode: HeadingMode, trend: Trend): NavigationStatus {
  if (mode === 'hot-cold') {
    return {
      modeKey: MODE_LABELS[mode],
      trendKey: TREND_LABELS[trend],
      hintKey: 'navigation.hint.startWalking',
    };
  }
  return { modeKey: MODE_LABELS[mode], trendKey: null, hintKey: null };
}

export function walkMinutes(startedAt: number, finishedAt: number): number {
  return Math.max(1, Math.round((finishedAt - startedAt) / 60_000));
}

export function osmUrl(osmId: string): string {
  const types: Readonly<Record<string, string>> = { n: 'node', w: 'way', r: 'relation' };
  return `https://www.openstreetmap.org/${types[osmId[0] ?? ''] ?? 'node'}/${osmId.slice(1)}`;
}

export function googleMapsUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${String(lat)},${String(lon)}`;
}
