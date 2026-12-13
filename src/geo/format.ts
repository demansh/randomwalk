export type DistanceLocale = 'ru' | 'en';

const UNITS: Record<DistanceLocale, { meters: string; kilometers: string }> = {
  ru: { meters: 'м', kilometers: 'км' },
  en: { meters: 'm', kilometers: 'km' },
};

const NBSP = ' ';

export function formatDistance(meters: number, locale: DistanceLocale): string {
  if (!Number.isFinite(meters)) {
    throw new RangeError(`Distance must be finite, got ${String(meters)}`);
  }
  const units = UNITS[locale];
  const nonNegativeMeters = Math.max(0, meters);
  const roundedMeters = Math.round(nonNegativeMeters / 10) * 10;
  if (roundedMeters < 1000) {
    return `${String(roundedMeters)}${NBSP}${units.meters}`;
  }
  const kilometers = Math.round(nonNegativeMeters / 100) / 10;
  return `${kilometers.toFixed(1)}${NBSP}${units.kilometers}`;
}
