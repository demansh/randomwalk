import { angleDiff, bearingDegrees, distanceMeters, type LatLon } from '../geo';
import type { OsmId, Poi, PoiDataset } from '../poi';
import { weightedPick, type RandomSource } from './random';

export const RING_TOLERANCES_METERS = [500, 1000] as const;
export const MIN_TARGET_DISTANCE_METERS = 300;
const MAX_RING_TOLERANCE_METERS = Math.max(...RING_TOLERANCES_METERS);

export const REROLL_SECTOR_THRESHOLDS_DEGREES = [90, 45, 0] as const;

export type PickTargetParams = {
  position: LatLon;
  radiusKm: number;
  dataset: Pick<PoiDataset, 'items'>;
  offeredIds: Iterable<OsmId>;
  prevBearing?: number | undefined;
  random: RandomSource;
};

export type PickResult =
  { kind: 'picked'; poi: Poi; distanceM: number; bearing: number } | { kind: 'none' };

type Candidate = { poi: Poi; distanceM: number; bearing: number };

function restrictToOtherDirection(
  candidates: readonly Candidate[],
  prevBearing: number | undefined,
): readonly Candidate[] {
  if (prevBearing === undefined) {
    return candidates;
  }
  for (const threshold of REROLL_SECTOR_THRESHOLDS_DEGREES) {
    const inSector = candidates.filter(
      (candidate) => angleDiff(candidate.bearing, prevBearing) >= threshold,
    );
    if (inSector.length > 0) {
      return inSector;
    }
  }
  return candidates;
}

export function pickTarget({
  position,
  radiusKm,
  dataset,
  offeredIds,
  prevBearing,
  random,
}: PickTargetParams): PickResult {
  if (!Number.isFinite(radiusKm) || radiusKm <= 0) {
    throw new RangeError(`radiusKm must be a positive number, got ${String(radiusKm)}`);
  }
  const radiusMeters = radiusKm * 1000;
  const excluded = new Set(offeredIds);

  const reachable = dataset.items.flatMap((poi) => {
    if (excluded.has(poi.id)) {
      return [];
    }
    const distanceM = distanceMeters(position, poi);
    const isReachable =
      distanceM >= MIN_TARGET_DISTANCE_METERS &&
      Math.abs(distanceM - radiusMeters) <= MAX_RING_TOLERANCE_METERS;
    return isReachable ? [{ poi, distanceM }] : [];
  });

  for (const tolerance of RING_TOLERANCES_METERS) {
    const inRing = reachable
      .filter(({ distanceM }) => Math.abs(distanceM - radiusMeters) <= tolerance)
      .map((candidate) => ({ ...candidate, bearing: bearingDegrees(position, candidate.poi) }));
    const chosen = weightedPick(
      restrictToOtherDirection(inRing, prevBearing),
      (candidate) => candidate.poi.score,
      random,
    );
    if (chosen) {
      return { kind: 'picked', ...chosen };
    }
  }
  return { kind: 'none' };
}
