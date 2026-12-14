import type { Bbox } from '../../src/geo';
import {
  POI_CATEGORIES,
  POI_DATASET_VERSION,
  type PoiCategory,
  type PoiDatasetJson,
  type PoiTuple,
} from '../../src/poi';
import type { ScoredPoi } from './types';

export const MIN_TOTAL_POIS = 300;
export const MIN_POIS_PER_CATEGORY = 1;

const COORDINATE_DECIMALS = 5;

export const CATEGORY_NAMES: Readonly<Record<PoiCategory, string>> = {
  1: 'park',
  2: 'art',
  3: 'landmark',
};

const roundCoordinate = (value: number): number => Number(value.toFixed(COORDINATE_DECIMALS));

export function countByCategory(
  pois: readonly { category: PoiCategory }[],
): Map<PoiCategory, number> {
  const counts = new Map<PoiCategory, number>(POI_CATEGORIES.map((category) => [category, 0]));
  for (const { category } of pois) {
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  return counts;
}

export function validatePois(pois: readonly ScoredPoi[]): string[] {
  const errors: string[] = [];
  if (pois.length < MIN_TOTAL_POIS) {
    errors.push(`Only ${String(pois.length)} places, expected at least ${String(MIN_TOTAL_POIS)}`);
  }
  for (const [category, count] of countByCategory(pois)) {
    if (count < MIN_POIS_PER_CATEGORY) {
      errors.push(`Category ${CATEGORY_NAMES[category]} has ${String(count)} places`);
    }
  }
  return errors;
}

function boundingBox(items: readonly PoiTuple[]): Bbox {
  const lats = items.map(([lat]) => lat);
  const lons = items.map(([, lon]) => lon);
  return [Math.min(...lats), Math.min(...lons), Math.max(...lats), Math.max(...lons)];
}

function toIsoSeconds(timestamp: string): string {
  return new Date(timestamp).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function toDataset(pois: readonly ScoredPoi[], dataTimestamp: string): PoiDatasetJson {
  if (pois.length === 0) {
    throw new RangeError('Cannot build a dataset without places');
  }
  const items = pois.map((poi): PoiTuple => [
    roundCoordinate(poi.point.lat),
    roundCoordinate(poi.point.lon),
    poi.category,
    poi.score,
    poi.nameRu,
    poi.nameEn,
    poi.nameLocal,
    poi.osmId,
    poi.kind,
  ]);
  return {
    version: POI_DATASET_VERSION,
    generatedAt: toIsoSeconds(dataTimestamp),
    bbox: boundingBox(items),
    items,
  };
}

export function serializeDataset(dataset: PoiDatasetJson): string {
  const header = [
    `  "version": ${JSON.stringify(dataset.version)}`,
    `  "generatedAt": ${JSON.stringify(dataset.generatedAt)}`,
    `  "bbox": ${JSON.stringify(dataset.bbox)}`,
  ];
  const items = dataset.items.map((item) => `    ${JSON.stringify(item)}`).join(',\n');
  return `{\n${header.join(',\n')},\n  "items": [\n${items}\n  ]\n}\n`;
}

export function summarize(dataset: PoiDatasetJson, rawBytes: number, gzipBytes: number): string {
  const categories = [...countByCategory(dataset.items.map(([, , category]) => ({ category })))]
    .map(([category, count]) => `${CATEGORY_NAMES[category]}=${String(count)}`)
    .join(' ');
  const scoreCounts = new Map<number, number>();
  for (const [, , , score] of dataset.items) {
    scoreCounts.set(score, (scoreCounts.get(score) ?? 0) + 1);
  }
  const scores = [...scoreCounts]
    .sort(([a], [b]) => a - b)
    .map(([score, count]) => `${String(score)}:${String(count)}`)
    .join(' ');
  const kb = (bytes: number): string => `${(bytes / 1024).toFixed(1)} KB`;
  return [
    `places: ${String(dataset.items.length)} (${categories})`,
    `scores: ${scores}`,
    `size: ${kb(rawBytes)} raw, ${kb(gzipBytes)} gzip`,
    `data timestamp: ${dataset.generatedAt}`,
  ].join('\n');
}
