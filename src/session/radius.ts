export const RADIUS_OPTIONS_KM = [1, 2, 3, 5, 8] as const;

export type RadiusKm = (typeof RADIUS_OPTIONS_KM)[number];

export const DEFAULT_RADIUS_KM: RadiusKm = 2;

export const isRadiusKm = (value: unknown): value is RadiusKm =>
  RADIUS_OPTIONS_KM.includes(value as RadiusKm);
