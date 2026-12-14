import type { Bbox } from '../geo';

export const POI_DATASET_VERSION = 2;

export const PoiCategory = {
  Park: 1,
  Art: 2,
  Landmark: 3,
} as const;

export type PoiCategory = (typeof PoiCategory)[keyof typeof PoiCategory];

export const POI_CATEGORIES: readonly PoiCategory[] = Object.values(PoiCategory);

export const POI_KINDS = [
  'park',
  'garden',
  'fountain',
  'gallery',
  'mural',
  'sculpture',
  'museum',
  'church',
  'mosque',
  'synagogue',
  'worship',
  'theatre',
  'cinema',
  'market',
  'viewpoint',
  'monument',
  'historic_site',
] as const;

export type PoiKind = (typeof POI_KINDS)[number];

export type OsmId = `${'n' | 'w' | 'r'}${number}`;

export type PoiTuple = readonly [
  lat: number,
  lon: number,
  category: PoiCategory,
  score: number,
  nameRu: string | null,
  nameEn: string | null,
  nameLocal: string | null,
  osmId: OsmId,
  kind: PoiKind | null,
];

export type PoiDatasetJson = {
  version: typeof POI_DATASET_VERSION;
  generatedAt: string;
  bbox: Bbox;
  items: readonly PoiTuple[];
};
