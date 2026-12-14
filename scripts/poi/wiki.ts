import {
  POI_DETAILS_VERSION,
  WIKI_LANGUAGES,
  type OsmId,
  type PoiDetails,
  type PoiDetailsJson,
  type WikiLanguage,
} from '../../src/poi';
import { compareOsmIds } from './dedupe';
import { USER_AGENT } from './overpass';
import type { OsmTags } from './types';

export const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';
export const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
export const wikipediaApi = (language: WikiLanguage): string =>
  `https://${language}.wikipedia.org/w/api.php`;

export const ENTITY_BATCH_SIZE = 50;
export const EXTRACT_BATCH_SIZE = 20;
export const IMAGE_BATCH_SIZE = 50;
export const MAX_CREDIT_LENGTH = 100;

const WIKIDATA_ID = /^Q[1-9]\d*$/;
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
const COMBINING_ACUTE = /́/g;
const HTML_TAG = /<[^>]*>/g;
const HTML_ENTITIES: Readonly<Record<string, string>> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
};

export type WikiBundle = {
  entities: unknown[];
  extracts: Record<WikiLanguage, unknown[]>;
  imageInfo: unknown[];
};

export type WikiPoi = { osmId: OsmId; tags: OsmTags };

type EntityInfo = { image: string | null; titles: Partial<Record<WikiLanguage, string>> };

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const collapseWhitespace = (text: string): string => text.replace(/\s+/g, ' ').trim();

export function wikidataIdOf(tags: OsmTags): string | null {
  const first = tags.wikidata?.split(';')[0]?.trim() ?? '';
  return WIKIDATA_ID.test(first) ? first : null;
}

export function parseEntities(responses: readonly unknown[]): Map<string, EntityInfo> {
  const entities = new Map<string, EntityInfo>();
  for (const response of responses) {
    if (!isObject(response) || !isObject(response.entities)) {
      continue;
    }
    for (const [key, entity] of Object.entries(response.entities)) {
      if (!isObject(entity) || 'missing' in entity) {
        continue;
      }
      const info = entityInfo(entity);
      entities.set(key, info);
      if (isNonEmptyString(entity.id)) {
        entities.set(entity.id, info);
      }
      if (isObject(entity.redirects) && isNonEmptyString(entity.redirects.from)) {
        entities.set(entity.redirects.from, info);
      }
    }
  }
  return entities;
}

function entityInfo(entity: JsonObject): EntityInfo {
  const claims = isObject(entity.claims) ? entity.claims : {};
  const firstImageClaim: unknown = asArray(claims.P18)[0];
  const snak = isObject(firstImageClaim) ? firstImageClaim.mainsnak : undefined;
  const datavalue = isObject(snak) ? snak.datavalue : undefined;
  const image = isObject(datavalue) && isNonEmptyString(datavalue.value) ? datavalue.value : null;

  const sitelinks = isObject(entity.sitelinks) ? entity.sitelinks : {};
  const titles: Partial<Record<WikiLanguage, string>> = {};
  for (const language of WIKI_LANGUAGES) {
    const link = sitelinks[`${language}wiki`];
    if (isObject(link) && isNonEmptyString(link.title)) {
      titles[language] = link.title;
    }
  }
  return { image, titles };
}

type TitleLookup<T> = (title: string) => T | null;

function queryPages<T>(
  responses: readonly unknown[],
  valueOf: (page: JsonObject) => T | null,
): TitleLookup<T> {
  const aliases = new Map<string, string>();
  const values = new Map<string, T>();
  for (const response of responses) {
    const query = isObject(response) ? response.query : undefined;
    if (!isObject(query)) {
      continue;
    }
    for (const alias of [...asArray(query.normalized), ...asArray(query.redirects)]) {
      if (isObject(alias) && isNonEmptyString(alias.from) && isNonEmptyString(alias.to)) {
        aliases.set(alias.from, alias.to);
      }
    }
    for (const page of asArray(query.pages)) {
      if (!isObject(page) || !isNonEmptyString(page.title)) {
        continue;
      }
      const value = valueOf(page);
      if (value !== null) {
        values.set(page.title, value);
      }
    }
  }
  return (title) => {
    let current = title;
    for (let hops = 0; hops < 3 && !values.has(current); hops++) {
      const next = aliases.get(current);
      if (next === undefined) {
        break;
      }
      current = next;
    }
    return values.get(current) ?? null;
  };
}

export function cleanExtract(text: string): string {
  return collapseWhitespace(text.replace(COMBINING_ACUTE, ''));
}

export function parseExtracts(responses: readonly unknown[]): TitleLookup<string> {
  return queryPages(responses, (page) => {
    const extract = isNonEmptyString(page.extract) ? cleanExtract(page.extract) : '';
    return extract === '' ? null : extract;
  });
}

function decodeHtmlText(html: string): string {
  return collapseWhitespace(
    html.replace(HTML_TAG, ' ').replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (entity) => {
      return HTML_ENTITIES[entity] ?? entity;
    }),
  );
}

function truncate(text: string, maxLength: number): string {
  return text.length <= maxLength ? text : `${text.slice(0, maxLength - 1).trimEnd()}…`;
}

function metadataValue(metadata: JsonObject, key: string): string | null {
  const field = metadata[key];
  if (!isObject(field) || !isNonEmptyString(field.value)) {
    return null;
  }
  const text = decodeHtmlText(field.value);
  return text === '' ? null : text;
}

export function creditOf(artist: string | null, license: string | null): string | null {
  const parts = [artist ? truncate(artist, MAX_CREDIT_LENGTH) : null, license].filter(
    (part): part is string => part !== null,
  );
  return parts.length > 0 ? parts.join(', ') : null;
}

export function parseImageInfo(responses: readonly unknown[]): TitleLookup<string | null> {
  const credits = queryPages<{ credit: string | null }>(responses, (page) => {
    const info: unknown = asArray(page.imageinfo)[0];
    const metadata = isObject(info) && isObject(info.extmetadata) ? info.extmetadata : null;
    if (metadata === null) {
      return null;
    }
    return {
      credit: creditOf(
        metadataValue(metadata, 'Artist'),
        metadataValue(metadata, 'LicenseShortName'),
      ),
    };
  });
  return (title) => credits(title)?.credit ?? null;
}

export const fileTitle = (file: string): string => `File:${file}`;

export function buildDetails(pois: readonly WikiPoi[], bundle: WikiBundle): PoiDetailsJson {
  const entities = parseEntities(bundle.entities);
  const extracts = {
    ru: parseExtracts(bundle.extracts.ru),
    en: parseExtracts(bundle.extracts.en),
  } satisfies Record<WikiLanguage, TitleLookup<string>>;
  const credits = parseImageInfo(bundle.imageInfo);

  const items: Record<OsmId, PoiDetails> = {};
  const sorted = [...pois].sort((a, b) => compareOsmIds(a.osmId, b.osmId));
  for (const poi of sorted) {
    const id = wikidataIdOf(poi.tags);
    const entity = id === null ? undefined : entities.get(id);
    if (!entity) {
      continue;
    }
    const details: PoiDetails = {};
    if (entity.image !== null) {
      details.image = { file: entity.image, credit: credits(fileTitle(entity.image)) };
    }
    for (const language of WIKI_LANGUAGES) {
      const title = entity.titles[language];
      const extract = title === undefined ? null : extracts[language](title);
      if (title !== undefined && extract !== null) {
        details[language] = { title, extract };
      }
    }
    if (Object.keys(details).length > 0) {
      items[poi.osmId] = details;
    }
  }
  return { version: POI_DETAILS_VERSION, items };
}

export function serializeDetails(details: PoiDetailsJson): string {
  const entries = Object.entries(details.items).map(
    ([id, value]) => `    ${JSON.stringify(id)}: ${JSON.stringify(value)}`,
  );
  const body = entries.length > 0 ? `\n${entries.join(',\n')}\n  ` : '';
  return `{\n  "version": ${JSON.stringify(details.version)},\n  "items": {${body}}\n}\n`;
}

export function summarizeDetails(details: PoiDetailsJson, gzipBytes: number): string {
  const values = Object.values(details.items);
  const count = (predicate: (item: PoiDetails) => boolean) =>
    String(values.filter(predicate).length);
  return (
    `details: ${String(values.length)} places ` +
    `(photo=${count((item) => item.image !== undefined)} ` +
    `ru=${count((item) => item.ru !== undefined)} en=${count((item) => item.en !== undefined)}), ` +
    `${(gzipBytes / 1024).toFixed(1)} KB gzip`
  );
}

export class WikiError extends Error {}

export type FetchWikiOptions = {
  fetchFn?: typeof fetch;
  pauseMs?: number;
  sleep?: (ms: number) => Promise<void>;
  log?: (message: string) => void;
  maxAttempts?: number;
  baseDelayMs?: number;
  requestTimeoutMs?: number;
};

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export async function fetchJson(
  endpoint: string,
  params: Readonly<Record<string, string>>,
  {
    fetchFn = fetch,
    sleep = defaultSleep,
    log = () => undefined,
    maxAttempts = 4,
    baseDelayMs = 5_000,
    requestTimeoutMs = 60_000,
  }: FetchWikiOptions = {},
): Promise<unknown> {
  const url = `${endpoint}?${new URLSearchParams({ format: 'json', ...params }).toString()}`;
  for (let attempt = 1; ; attempt++) {
    let response: Response;
    try {
      response = await fetchFn(url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(requestTimeoutMs),
      });
    } catch (error) {
      throw new WikiError(`Request to ${endpoint} failed: ${String(error)}`, { cause: error });
    }
    if (response.ok) {
      return response.json();
    }
    if (!RETRYABLE_STATUSES.has(response.status) || attempt >= maxAttempts) {
      throw new WikiError(
        `${endpoint} responded ${String(response.status)} after ${String(attempt)} attempt(s)`,
      );
    }
    const delayMs = retryAfterMs(response) ?? baseDelayMs * 3 ** (attempt - 1);
    log(`${endpoint} responded ${String(response.status)}, retrying in ${String(delayMs)} ms`);
    await sleep(delayMs);
  }
}

export function retryAfterMs(response: Response): number | null {
  const seconds = Number(response.headers.get('retry-after'));
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 120) * 1000 : null;
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

function missingEntityId(response: unknown): string | null {
  const error = isObject(response) ? response.error : undefined;
  if (isObject(error) && error.code === 'no-such-entity' && isNonEmptyString(error.id)) {
    return error.id;
  }
  return null;
}

async function fetchEntities(ids: readonly string[], options: FetchWikiOptions): Promise<unknown> {
  let remaining = [...ids];
  while (remaining.length > 0) {
    const response = await fetchJson(
      WIKIDATA_API,
      {
        action: 'wbgetentities',
        props: 'claims|sitelinks',
        sitefilter: WIKI_LANGUAGES.map((language) => `${language}wiki`).join('|'),
        ids: remaining.join('|'),
      },
      options,
    );
    const missing = missingEntityId(response);
    if (missing === null) {
      return response;
    }
    options.log?.(`Wikidata has no entity ${missing}, skipping it`);
    remaining = remaining.filter((id) => id !== missing);
  }
  return {};
}

export async function fetchWikiBundle(
  pois: readonly WikiPoi[],
  rawOptions: FetchWikiOptions = {},
): Promise<WikiBundle> {
  const { pauseMs = 1_000, sleep = defaultSleep } = rawOptions;
  let isFirstRequest = true;
  const politeFetch: typeof fetch = async (input, init) => {
    if (!isFirstRequest) {
      await sleep(pauseMs);
    }
    isFirstRequest = false;
    return (rawOptions.fetchFn ?? fetch)(input, init);
  };
  const options: FetchWikiOptions = { ...rawOptions, fetchFn: politeFetch };

  const ids = [
    ...new Set(pois.map((poi) => wikidataIdOf(poi.tags)).filter((id) => id !== null)),
  ].sort();

  const entities: unknown[] = [];
  for (const batch of chunk(ids, ENTITY_BATCH_SIZE)) {
    entities.push(await fetchEntities(batch, options));
  }
  const parsed = [...parseEntities(entities).values()];

  const extracts: Record<WikiLanguage, unknown[]> = { ru: [], en: [] };
  for (const language of WIKI_LANGUAGES) {
    const titles = [...new Set(parsed.flatMap((entity) => entity.titles[language] ?? []))].sort();
    for (const batch of chunk(titles, EXTRACT_BATCH_SIZE)) {
      extracts[language].push(
        await fetchJson(
          wikipediaApi(language),
          {
            action: 'query',
            formatversion: '2',
            prop: 'extracts',
            exintro: '1',
            explaintext: '1',
            exsentences: '2',
            exlimit: 'max',
            redirects: '1',
            titles: batch.join('|'),
          },
          options,
        ),
      );
    }
  }

  const files = [...new Set(parsed.flatMap((entity) => entity.image ?? []))].sort();
  const imageInfo: unknown[] = [];
  for (const batch of chunk(files.map(fileTitle), IMAGE_BATCH_SIZE)) {
    imageInfo.push(
      await fetchJson(
        COMMONS_API,
        {
          action: 'query',
          formatversion: '2',
          prop: 'imageinfo',
          iiprop: 'extmetadata',
          iiextmetadatafilter: 'Artist|LicenseShortName',
          titles: batch.join('|'),
        },
        options,
      ),
    );
  }

  return { entities, extracts, imageInfo };
}

export function parseWikiBundle(raw: string): WikiBundle {
  const json: unknown = JSON.parse(raw);
  if (!isObject(json) || !isObject(json.extracts)) {
    throw new WikiError('Cached wiki bundle is malformed');
  }
  return {
    entities: asArray(json.entities),
    extracts: { ru: asArray(json.extracts.ru), en: asArray(json.extracts.en) },
    imageInfo: asArray(json.imageInfo),
  };
}
