import { distanceMeters } from '../../src/geo';
import type { OsmId } from '../../src/poi';
import type { ScoredPoi } from './types';

export const DUPLICATE_RADIUS_METERS = 50;

const TYPE_ORDER: Record<string, number> = { n: 0, w: 1, r: 2 };

export function compareOsmIds(a: OsmId, b: OsmId): number {
  const typeDelta = (TYPE_ORDER[a[0] ?? ''] ?? 0) - (TYPE_ORDER[b[0] ?? ''] ?? 0);
  return typeDelta !== 0 ? typeDelta : Number(a.slice(1)) - Number(b.slice(1));
}

function dedupeKey(poi: ScoredPoi): string | null {
  const name = poi.nameLocal ?? poi.nameEn ?? poi.nameRu;
  return name === null ? null : `${String(poi.category)}|${name.trim().toLowerCase()}`;
}

export function dedupe(pois: readonly ScoredPoi[]): ScoredPoi[] {
  const byPriority = [...pois].sort((a, b) => b.score - a.score || compareOsmIds(a.osmId, b.osmId));
  const keptByKey = new Map<string, ScoredPoi[]>();
  const kept: ScoredPoi[] = [];
  for (const poi of byPriority) {
    const key = dedupeKey(poi);
    if (key === null) {
      kept.push(poi);
      continue;
    }
    const sameKey = keptByKey.get(key) ?? [];
    const isDuplicate = sameKey.some(
      (other) => distanceMeters(other.point, poi.point) < DUPLICATE_RADIUS_METERS,
    );
    if (!isDuplicate) {
      sameKey.push(poi);
      keptByKey.set(key, sameKey);
      kept.push(poi);
    }
  }
  return kept.sort((a, b) => compareOsmIds(a.osmId, b.osmId));
}
