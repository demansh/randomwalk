import { PoiCategory, type PoiKind } from '../../src/poi';
import type { OsmTags } from './types';

const MURAL_ARTWORK = new Set(['mural', 'graffiti', 'mosaic', 'painting']);
const SCULPTURE_ARTWORK = new Set(['sculpture', 'statue', 'bust', 'installation', 'relief']);
const SCULPTURE_MEMORIAL = new Set(['statue', 'bust', 'sculpture']);
const MONUMENT_HISTORIC = new Set(['memorial', 'monument']);
const HISTORIC_SITE = new Set(['ruins', 'archaeological_site', 'tomb', 'castle', 'fort']);
const RELIGION_KIND: Readonly<Record<string, PoiKind>> = {
  christian: 'church',
  muslim: 'mosque',
  jewish: 'synagogue',
};

const has = (set: ReadonlySet<string>, value: string | undefined): boolean =>
  value !== undefined && set.has(value);

function parkKind(tags: OsmTags): PoiKind | null {
  if (tags.leisure === 'park') {
    return 'park';
  }
  return tags.leisure === 'garden' ? 'garden' : null;
}

function artKind(tags: OsmTags): PoiKind | null {
  if (tags.amenity === 'fountain' || tags.artwork_type === 'fountain') {
    return 'fountain';
  }
  if (tags.tourism === 'gallery' || tags.amenity === 'arts_centre') {
    return 'gallery';
  }
  if (has(MURAL_ARTWORK, tags.artwork_type)) {
    return 'mural';
  }
  if (has(SCULPTURE_ARTWORK, tags.artwork_type) || has(SCULPTURE_MEMORIAL, tags.memorial)) {
    return 'sculpture';
  }
  return null;
}

function landmarkKind(tags: OsmTags): PoiKind | null {
  if (tags.tourism === 'museum') {
    return 'museum';
  }
  if (tags.amenity === 'place_of_worship') {
    return (tags.religion !== undefined ? RELIGION_KIND[tags.religion] : undefined) ?? 'worship';
  }
  if (tags.amenity === 'theatre') {
    return 'theatre';
  }
  if (tags.amenity === 'cinema') {
    return 'cinema';
  }
  if (tags.amenity === 'marketplace') {
    return 'market';
  }
  if (tags.tourism === 'viewpoint') {
    return 'viewpoint';
  }
  if (has(MONUMENT_HISTORIC, tags.historic)) {
    return 'monument';
  }
  return has(HISTORIC_SITE, tags.historic) ? 'historic_site' : null;
}

export function kindOf(tags: OsmTags, category: PoiCategory): PoiKind | null {
  switch (category) {
    case PoiCategory.Park:
      return parkKind(tags);
    case PoiCategory.Art:
      return artKind(tags);
    case PoiCategory.Landmark:
      return landmarkKind(tags);
  }
}
