import { hasName, isMural } from './filter';
import type { PoiCandidate, ScoredPoi } from './types';

export function scoreOf(candidate: PoiCandidate): number {
  const { tags } = candidate;
  let score = 1;
  if (tags.wikidata !== undefined || tags.wikipedia !== undefined) {
    score += 3;
  }
  if (tags.heritage !== undefined) {
    score += 2;
  }
  if (hasName(candidate)) {
    score += 1;
  }
  if (isMural(candidate)) {
    score += 2;
  }
  if (tags.tourism === 'viewpoint') {
    score += 1;
  }
  return score;
}

export function score(candidate: PoiCandidate): ScoredPoi {
  return { ...candidate, score: scoreOf(candidate) };
}
