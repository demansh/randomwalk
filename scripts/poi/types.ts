import type { LatLon } from '../../src/geo';
import type { OsmId, PoiCategory, PoiKind } from '../../src/poi';

export type OsmTags = Readonly<Record<string, string>>;

export type OverpassNode = {
  type: 'node';
  id: number;
  lat: number;
  lon: number;
  tags: OsmTags;
};

export type OverpassWay = {
  type: 'way';
  id: number;
  geometry: readonly LatLon[];
  tags: OsmTags;
};

export type OverpassRelationMember = {
  type: 'node' | 'way' | 'relation';
  role: string;
  points: readonly LatLon[];
};

export type OverpassRelation = {
  type: 'relation';
  id: number;
  members: readonly OverpassRelationMember[];
  tags: OsmTags;
};

export type OverpassElement = OverpassNode | OverpassWay | OverpassRelation;

export type OverpassResponse = {
  dataTimestamp: string;
  elements: readonly OverpassElement[];
};

export type PoiCandidate = {
  osmId: OsmId;
  category: PoiCategory;
  kind: PoiKind | null;
  point: LatLon;
  nameRu: string | null;
  nameEn: string | null;
  nameLocal: string | null;
  tags: OsmTags;
};

export type ScoredPoi = PoiCandidate & { score: number };
