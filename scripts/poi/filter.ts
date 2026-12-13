import { PoiCategory } from '../../src/poi';
import type { PoiCandidate } from './types';

const RESTRICTED_ACCESS = new Set(['private', 'no']);

export function hasName(candidate: PoiCandidate): boolean {
  return candidate.nameLocal !== null || candidate.nameEn !== null || candidate.nameRu !== null;
}

export function isMural(candidate: PoiCandidate): boolean {
  return candidate.tags.artwork_type === 'mural';
}

export function isAllowed(candidate: PoiCandidate): boolean {
  const { access, brand } = candidate.tags;
  if (access !== undefined && RESTRICTED_ACCESS.has(access)) {
    return false;
  }
  if (candidate.category === PoiCategory.Cafe && brand !== undefined) {
    return false;
  }
  return hasName(candidate) || isMural(candidate);
}
