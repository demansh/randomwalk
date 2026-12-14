import type { OsmId } from './format';
import { isOsmId, PoiDatasetError } from './dataset';

export const POI_DETAILS_VERSION = 1;
export const POI_DETAILS_FILE_NAME = 'poi-details.json';
export const WIKI_LANGUAGES = ['ru', 'en'] as const;

export type WikiLanguage = (typeof WIKI_LANGUAGES)[number];

export type PoiArticle = { title: string; extract: string };

export type PoiImage = { file: string; credit: string | null };

export type PoiDetails = { image?: PoiImage } & Partial<Record<WikiLanguage, PoiArticle>>;

export type PoiDetailsJson = {
  version: typeof POI_DETAILS_VERSION;
  items: Readonly<Record<OsmId, PoiDetails>>;
};

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

function parseArticle(value: unknown): PoiArticle | undefined {
  if (!isObject(value) || !isNonEmptyString(value.title) || !isNonEmptyString(value.extract)) {
    return undefined;
  }
  return { title: value.title, extract: value.extract };
}

function parseImage(value: unknown): PoiImage | undefined {
  if (!isObject(value) || !isNonEmptyString(value.file)) {
    return undefined;
  }
  return { file: value.file, credit: isNonEmptyString(value.credit) ? value.credit : null };
}

function parseEntry(value: unknown): PoiDetails | null {
  if (!isObject(value)) {
    return null;
  }
  const details: PoiDetails = {};
  const image = parseImage(value.image);
  if (image) {
    details.image = image;
  }
  for (const language of WIKI_LANGUAGES) {
    const article = parseArticle(value[language]);
    if (article) {
      details[language] = article;
    }
  }
  return Object.keys(details).length > 0 ? details : null;
}

export function parsePoiDetails(json: unknown): ReadonlyMap<OsmId, PoiDetails> {
  if (!isObject(json)) {
    throw new PoiDatasetError('details must be a JSON object');
  }
  if (json.version !== POI_DETAILS_VERSION) {
    throw new PoiDatasetError(`unsupported details version ${JSON.stringify(json.version)}`);
  }
  if (!isObject(json.items)) {
    throw new PoiDatasetError('details items must be an object');
  }
  const details = new Map<OsmId, PoiDetails>();
  for (const [id, value] of Object.entries(json.items)) {
    const entry = isOsmId(id) ? parseEntry(value) : null;
    if (entry) {
      details.set(id as OsmId, entry);
    }
  }
  return details;
}

export async function loadPoiDetails(
  fetchFn: typeof fetch,
  baseUrl: string = import.meta.env.BASE_URL,
): Promise<ReadonlyMap<OsmId, PoiDetails>> {
  const url = `${baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`}${POI_DETAILS_FILE_NAME}`;
  const response = await fetchFn(url);
  if (!response.ok) {
    throw new PoiDatasetError(`failed to load ${url}: HTTP ${String(response.status)}`);
  }
  return parsePoiDetails(await response.json());
}

export function articleFor(
  details: PoiDetails,
  language: WikiLanguage,
): { language: WikiLanguage; article: PoiArticle } | null {
  const ordered = [language, ...WIKI_LANGUAGES.filter((other) => other !== language)];
  for (const candidate of ordered) {
    const article = details[candidate];
    if (article) {
      return { language: candidate, article };
    }
  }
  return null;
}

const wikiPath = (title: string): string => encodeURIComponent(title.replaceAll(' ', '_'));

export const commonsImageUrl = (file: string, width = 640): string =>
  `https://commons.wikimedia.org/wiki/Special:FilePath/${wikiPath(file)}?width=${String(width)}`;

export const commonsFilePageUrl = (file: string): string =>
  `https://commons.wikimedia.org/wiki/File:${wikiPath(file)}`;

export const wikipediaUrl = (language: WikiLanguage, title: string): string =>
  `https://${language}.wikipedia.org/wiki/${wikiPath(title)}`;
