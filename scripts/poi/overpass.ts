import type { LatLon } from '../../src/geo';
import type { OsmTags, OverpassElement, OverpassRelationMember, OverpassResponse } from './types';

export const DEFAULT_OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
export const USER_AGENT = 'randomwalk-poi-builder';

const YEREVAN_AREA =
  'area["boundary"="administrative"]["admin_level"="4"]["name:en"="Yerevan"]->.yerevan;';

export const OVERPASS_QUERY = [
  '[out:json][timeout:180];',
  YEREVAN_AREA,
  '(',
  '  nwr["amenity"="cafe"](area.yerevan);',
  '  nwr["leisure"~"^(park|garden)$"](area.yerevan);',
  '  nwr["tourism"="artwork"](area.yerevan);',
  '  nwr["amenity"="fountain"](area.yerevan);',
  '  nwr["historic"](area.yerevan);',
  '  nwr["tourism"~"^(attraction|viewpoint)$"](area.yerevan);',
  '  nwr["building"]["wikidata"](area.yerevan);',
  ');',
  'out tags geom;',
].join('\n');

export class OverpassError extends Error {
  override readonly name = 'OverpassError';
}

const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

export type FetchRawOptions = {
  url: string;
  query?: string;
  maxAttempts?: number;
  baseDelayMs?: number;
  requestTimeoutMs?: number;
  fetchFn?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  log?: (message: string) => void;
};

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export async function fetchRaw({
  url,
  query = OVERPASS_QUERY,
  maxAttempts = 3,
  baseDelayMs = 10_000,
  requestTimeoutMs = 240_000,
  fetchFn = fetch,
  sleep = defaultSleep,
  log = () => undefined,
}: FetchRawOptions): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    let response: Response;
    try {
      response = await fetchFn(url, {
        method: 'POST',
        headers: {
          'User-Agent': USER_AGENT,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ data: query }).toString(),
        signal: AbortSignal.timeout(requestTimeoutMs),
      });
    } catch (error) {
      const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
      throw new OverpassError(`Overpass request to ${url} failed: ${String(cause)}`, {
        cause: error,
      });
    }

    if (response.ok) {
      return response.text();
    }

    const isRetryable = RETRYABLE_STATUSES.has(response.status);
    if (!isRetryable || attempt >= maxAttempts) {
      const body = (await response.text()).slice(0, 300);
      throw new OverpassError(
        `Overpass responded ${String(response.status)} after ${String(attempt)} attempt(s): ${body}`,
      );
    }

    const delayMs = baseDelayMs * 3 ** (attempt - 1);
    log(`Overpass responded ${String(response.status)}, retrying in ${String(delayMs)} ms`);
    await sleep(delayMs);
  }
}

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

function parsePoint(value: unknown): LatLon | null {
  if (!isObject(value) || !isFiniteNumber(value.lat) || !isFiniteNumber(value.lon)) {
    return null;
  }
  return { lat: value.lat, lon: value.lon };
}

function parsePoints(value: unknown): LatLon[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map(parsePoint).filter((point): point is LatLon => point !== null);
}

function parseTags(value: unknown): OsmTags {
  if (!isObject(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
}

function parseMember(value: unknown): OverpassRelationMember | null {
  if (!isObject(value)) {
    return null;
  }
  const { type, role } = value;
  if (type !== 'node' && type !== 'way' && type !== 'relation') {
    return null;
  }
  const nodePoint = parsePoint(value);
  return {
    type,
    role: typeof role === 'string' ? role : '',
    points: nodePoint ? [nodePoint] : parsePoints(value.geometry),
  };
}

function parseElement(value: unknown): OverpassElement | null {
  if (!isObject(value) || !isFiniteNumber(value.id)) {
    return null;
  }
  const { id } = value;
  const tags = parseTags(value.tags);
  switch (value.type) {
    case 'node': {
      const point = parsePoint(value);
      return point ? { type: 'node', id, ...point, tags } : null;
    }
    case 'way':
      return { type: 'way', id, geometry: parsePoints(value.geometry), tags };
    case 'relation': {
      const members = Array.isArray(value.members)
        ? value.members
            .map(parseMember)
            .filter((member): member is OverpassRelationMember => member !== null)
        : [];
      return { type: 'relation', id, members, tags };
    }
    default:
      return null;
  }
}

export function parseOverpassResponse(raw: string): OverpassResponse {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (error) {
    throw new OverpassError(`Overpass response is not valid JSON: ${String(error)}`);
  }
  if (!isObject(json)) {
    throw new OverpassError('Overpass response is not a JSON object');
  }
  if (typeof json.remark === 'string' && /error/i.test(json.remark)) {
    throw new OverpassError(`Overpass reported an error: ${json.remark}`);
  }
  const dataTimestamp = isObject(json.osm3s) ? json.osm3s.timestamp_osm_base : undefined;
  if (typeof dataTimestamp !== 'string' || Number.isNaN(Date.parse(dataTimestamp))) {
    throw new OverpassError('Overpass response has no valid osm3s.timestamp_osm_base');
  }
  if (!Array.isArray(json.elements)) {
    throw new OverpassError('Overpass response has no elements array');
  }
  const elements = json.elements
    .map(parseElement)
    .filter((element): element is OverpassElement => element !== null);
  return { dataTimestamp, elements };
}
