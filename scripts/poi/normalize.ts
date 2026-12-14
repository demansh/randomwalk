import { centroid, nearestPointOnRing, type LatLon } from '../../src/geo';
import { PoiCategory, type OsmId } from '../../src/poi';
import { kindOf } from './kind';
import type { OsmTags, OverpassElement, OverpassRelation, PoiCandidate } from './types';

const EXCLUDED_HISTORIC = new Set(['boundary_stone', 'no']);
const PARK_LEISURE = new Set(['park', 'garden']);
const ART_TOURISM = new Set(['artwork', 'gallery']);
const ART_AMENITY = new Set(['fountain', 'arts_centre']);
const LANDMARK_TOURISM = new Set(['attraction', 'viewpoint', 'museum']);
const LANDMARK_AMENITY = new Set(['place_of_worship', 'theatre', 'cinema', 'marketplace']);
const OUTER_ROLES = new Set(['outer', '']);
const OSM_TYPE_PREFIX = { node: 'n', way: 'w', relation: 'r' } as const;

function isOfficeOrEmbassy(tags: OsmTags): boolean {
  return tags.office !== undefined || tags.diplomatic !== undefined || tags.amenity === 'embassy';
}

export function categorize(tags: OsmTags): PoiCategory | null {
  if (tags.leisure !== undefined && PARK_LEISURE.has(tags.leisure)) {
    return PoiCategory.Park;
  }
  const isArtTourism = tags.tourism !== undefined && ART_TOURISM.has(tags.tourism);
  const isArtAmenity = tags.amenity !== undefined && ART_AMENITY.has(tags.amenity);
  if (isArtTourism || isArtAmenity) {
    return PoiCategory.Art;
  }
  const isHistoric = tags.historic !== undefined && !EXCLUDED_HISTORIC.has(tags.historic);
  const isLandmarkTourism = tags.tourism !== undefined && LANDMARK_TOURISM.has(tags.tourism);
  const isLandmarkAmenity = tags.amenity !== undefined && LANDMARK_AMENITY.has(tags.amenity);
  const isNotableBuilding =
    tags.building !== undefined && tags.wikidata !== undefined && !isOfficeOrEmbassy(tags);
  if (isHistoric || isLandmarkTourism || isLandmarkAmenity || isNotableBuilding) {
    return PoiCategory.Landmark;
  }
  return null;
}

function relationOutline(relation: OverpassRelation): LatLon[] {
  const outerPoints = relation.members
    .filter((member) => member.type === 'way' && OUTER_ROLES.has(member.role))
    .flatMap((member) => member.points);
  return outerPoints.length > 0 ? outerPoints : relation.members.flatMap((member) => member.points);
}

function outline(element: OverpassElement): readonly LatLon[] {
  switch (element.type) {
    case 'node':
      return [{ lat: element.lat, lon: element.lon }];
    case 'way':
      return element.geometry;
    case 'relation':
      return relationOutline(element);
  }
}

export function destinationPoint(element: OverpassElement, category: PoiCategory): LatLon | null {
  if (element.type === 'node') {
    return { lat: element.lat, lon: element.lon };
  }
  const points = outline(element);
  if (points.length === 0) {
    return null;
  }
  const center = centroid(points);
  return category === PoiCategory.Park ? nearestPointOnRing(points, center) : center;
}

function cleanName(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function toOsmId(element: OverpassElement): OsmId {
  return `${OSM_TYPE_PREFIX[element.type]}${String(element.id)}` as OsmId;
}

export function normalize(element: OverpassElement): PoiCandidate | null {
  const category = categorize(element.tags);
  if (category === null) {
    return null;
  }
  const point = destinationPoint(element, category);
  if (point === null) {
    return null;
  }
  return {
    osmId: toOsmId(element),
    category,
    kind: kindOf(element.tags, category),
    point,
    nameRu: cleanName(element.tags['name:ru']),
    nameEn: cleanName(element.tags['name:en']),
    nameLocal: cleanName(element.tags.name),
    tags: element.tags,
  };
}
