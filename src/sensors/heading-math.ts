import {
  bearingDegrees,
  distanceMeters,
  normalizeDegrees,
  toDegrees,
  toRadians,
  type LatLon,
} from '../geo';

export type HeadingMode = 'compass' | 'gps-course' | 'hot-cold';
export type Trend = 'warmer' | 'colder' | 'same';

export const COMPASS_FRESHNESS_MS = 2000;
export const MIN_WALKING_SPEED_MPS = 0.7;
export const MIN_COURSE_DISTANCE_M = 10;
export const TREND_WINDOW_MS = 20_000;
export const TREND_THRESHOLD_M = 10;

export function compassHeadingFromEuler(alpha: number, beta: number, gamma: number): number {
  const a = toRadians(alpha);
  const b = toRadians(beta);
  const g = toRadians(gamma);
  const topEast = -Math.sin(a) * Math.cos(b);
  const topNorth = Math.cos(a) * Math.cos(b);
  const backEast = -Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g);
  const backNorth = -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g);
  const useTopEdge = Math.hypot(topEast, topNorth) >= Math.hypot(backEast, backNorth);
  const [east, north] = useTopEdge ? [topEast, topNorth] : [backEast, backNorth];
  return normalizeDegrees(toDegrees(Math.atan2(east, north)));
}

export function smoothHeading(previous: number | null, next: number, factor: number): number {
  if (previous === null) {
    return normalizeDegrees(next);
  }
  const prevRad = toRadians(previous);
  const nextRad = toRadians(next);
  const x = (1 - factor) * Math.sin(prevRad) + factor * Math.sin(nextRad);
  const y = (1 - factor) * Math.cos(prevRad) + factor * Math.cos(nextRad);
  if (Math.hypot(x, y) < 1e-9) {
    return normalizeDegrees(next);
  }
  return normalizeDegrees(toDegrees(Math.atan2(x, y)));
}

export function courseFromFixes(previous: LatLon, current: LatLon): number | null {
  return distanceMeters(previous, current) >= MIN_COURSE_DISTANCE_M
    ? bearingDegrees(previous, current)
    : null;
}

export type ModeInput = {
  lastCompassAt: number | null;
  now: number;
  speedMps: number | null;
};

export function selectMode({ lastCompassAt, now, speedMps }: ModeInput): HeadingMode {
  if (lastCompassAt !== null && now - lastCompassAt <= COMPASS_FRESHNESS_MS) {
    return 'compass';
  }
  if (speedMps !== null && speedMps >= MIN_WALKING_SPEED_MPS) {
    return 'gps-course';
  }
  return 'hot-cold';
}

export type DistanceSample = { timestamp: number; distanceM: number };

export function distanceTrend(
  history: readonly DistanceSample[],
  windowMs: number = TREND_WINDOW_MS,
  thresholdM: number = TREND_THRESHOLD_M,
): Trend {
  const latest = history[history.length - 1];
  if (!latest) {
    return 'same';
  }
  const earliest = history.find((sample) => sample.timestamp >= latest.timestamp - windowMs);
  const delta = latest.distanceM - (earliest ?? latest).distanceM;
  if (delta < -thresholdM) {
    return 'warmer';
  }
  return delta > thresholdM ? 'colder' : 'same';
}
