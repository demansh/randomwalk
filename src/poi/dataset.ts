import { isInBbox, type Bbox, type LatLon } from '../geo';
import {
  POI_CATEGORIES,
  POI_DATASET_VERSION,
  POI_KINDS,
  type OsmId,
  type PoiCategory,
  type PoiKind,
} from './format';

export type PoiNames = {
  ru: string | null;
  en: string | null;
  local: string | null;
};

export type Poi = LatLon & {
  id: OsmId;
  category: PoiCategory;
  kind: PoiKind | null;
  score: number;
  names: PoiNames;
};

export type PoiDataset = {
  version: typeof POI_DATASET_VERSION;
  generatedAt: string;
  bbox: Bbox;
  items: readonly Poi[];
};

export class PoiDatasetError extends Error {
  override readonly name = 'PoiDatasetError';
}

export const COVERAGE_MARGIN_METERS = 1000;
export const POI_FILE_NAME = 'poi.json';

const TUPLE_LENGTH = 9;
const OSM_ID_PATTERN = /^[nwr]\d+$/;

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isLatitude = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= -90 && value <= 90;

const isLongitude = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= -180 && value <= 180;

const isCategory = (value: unknown): value is PoiCategory =>
  POI_CATEGORIES.includes(value as PoiCategory);

const isKind = (value: unknown): value is PoiKind | null =>
  value === null || POI_KINDS.includes(value as PoiKind);

const isScore = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1;

const isName = (value: unknown): value is string | null =>
  value === null || (typeof value === 'string' && value.length > 0);

export const isOsmId = (value: unknown): value is OsmId =>
  typeof value === 'string' && OSM_ID_PATTERN.test(value);

export function isPoi(value: unknown): value is Poi {
  if (!isObject(value) || !isObject(value.names)) {
    return false;
  }
  const { names } = value;
  return (
    isOsmId(value.id) &&
    isLatitude(value.lat) &&
    isLongitude(value.lon) &&
    isCategory(value.category) &&
    isKind(value.kind) &&
    isScore(value.score) &&
    isName(names.ru) &&
    isName(names.en) &&
    isName(names.local)
  );
}

function parseBbox(value: unknown): Bbox {
  if (!Array.isArray(value) || value.length !== 4) {
    throw new PoiDatasetError('bbox must be an array of 4 numbers');
  }
  const [minLat, minLon, maxLat, maxLon] = value as unknown[];
  if (!isLatitude(minLat) || !isLatitude(maxLat) || !isLongitude(minLon) || !isLongitude(maxLon)) {
    throw new PoiDatasetError('bbox contains invalid coordinates');
  }
  if (minLat > maxLat || minLon > maxLon) {
    throw new PoiDatasetError('bbox minimum exceeds maximum');
  }
  return [minLat, minLon, maxLat, maxLon];
}

function parseItem(value: unknown, index: number): Poi {
  const fail = (reason: string): never => {
    throw new PoiDatasetError(`items[${String(index)}]: ${reason}`);
  };
  if (!Array.isArray(value) || value.length !== TUPLE_LENGTH) {
    return fail(`expected a tuple of ${String(TUPLE_LENGTH)} values`);
  }
  const [lat, lon, category, score, nameRu, nameEn, nameLocal, id, kind] = value as unknown[];
  if (!isLatitude(lat) || !isLongitude(lon)) {
    return fail('invalid coordinates');
  }
  if (!isCategory(category)) {
    return fail(`unknown category ${JSON.stringify(category)}`);
  }
  if (!isScore(score)) {
    return fail(`score must be an integer >= 1, got ${JSON.stringify(score)}`);
  }
  if (!isName(nameRu) || !isName(nameEn) || !isName(nameLocal)) {
    return fail('names must be non-empty strings or null');
  }
  if (!isOsmId(id)) {
    return fail(`invalid osm id ${JSON.stringify(id)}`);
  }
  if (!isKind(kind)) {
    return fail(`unknown kind ${JSON.stringify(kind)}`);
  }
  return {
    id,
    lat,
    lon,
    category,
    kind,
    score,
    names: { ru: nameRu, en: nameEn, local: nameLocal },
  };
}

export function parsePoiDataset(json: unknown): PoiDataset {
  if (!isObject(json)) {
    throw new PoiDatasetError('dataset must be a JSON object');
  }
  if (json.version !== POI_DATASET_VERSION) {
    throw new PoiDatasetError(
      `unsupported version ${JSON.stringify(json.version)}, expected ${String(POI_DATASET_VERSION)}`,
    );
  }
  if (typeof json.generatedAt !== 'string' || Number.isNaN(Date.parse(json.generatedAt))) {
    throw new PoiDatasetError('generatedAt must be an ISO date string');
  }
  if (!Array.isArray(json.items)) {
    throw new PoiDatasetError('items must be an array');
  }
  const bbox = parseBbox(json.bbox);
  const items = json.items.map(parseItem);
  const seenIds = new Set<OsmId>();
  for (const [index, item] of items.entries()) {
    if (seenIds.has(item.id)) {
      throw new PoiDatasetError(`items[${String(index)}]: duplicate osm id ${item.id}`);
    }
    seenIds.add(item.id);
  }
  return { version: POI_DATASET_VERSION, generatedAt: json.generatedAt, bbox, items };
}

export async function loadPoiDataset(
  fetchFn: typeof fetch,
  baseUrl: string = import.meta.env.BASE_URL,
): Promise<PoiDataset> {
  const url = `${baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`}${POI_FILE_NAME}`;
  const response = await fetchFn(url);
  if (!response.ok) {
    throw new PoiDatasetError(`failed to load ${url}: HTTP ${String(response.status)}`);
  }
  let json: unknown;
  try {
    json = await response.json();
  } catch (error) {
    throw new PoiDatasetError(`${url} is not valid JSON: ${String(error)}`, { cause: error });
  }
  return parsePoiDataset(json);
}

export function isInCoverage(position: LatLon, dataset: Pick<PoiDataset, 'bbox'>): boolean {
  return isInBbox(position, dataset.bbox, COVERAGE_MARGIN_METERS);
}
