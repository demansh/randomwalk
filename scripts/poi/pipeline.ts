import { dedupe } from './dedupe';
import { isAllowed } from './filter';
import { normalize } from './normalize';
import { score } from './score';
import type { OverpassResponse, PoiCandidate, ScoredPoi } from './types';

export function buildPois(response: OverpassResponse): ScoredPoi[] {
  const candidates = response.elements
    .map(normalize)
    .filter((candidate): candidate is PoiCandidate => candidate !== null);
  return dedupe(candidates.filter(isAllowed).map(score));
}
