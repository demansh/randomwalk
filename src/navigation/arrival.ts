export const MIN_ARRIVAL_RADIUS_M = 30;
export const MAX_ARRIVAL_ACCURACY_M = 80;
export const REQUIRED_CONSECUTIVE_FIXES = 2;

export type ArrivalInput = { distanceM: number; accuracyM: number };
export type ArrivalResult = { arrived: boolean; isImprecise: boolean };

export type ArrivalDetector = {
  update: (input: ArrivalInput) => ArrivalResult;
  reset: () => void;
};

export function arrivalRadius(accuracyM: number): number {
  return Math.max(MIN_ARRIVAL_RADIUS_M, accuracyM);
}

export function createArrivalDetector(): ArrivalDetector {
  let consecutive = 0;
  return {
    update({ distanceM, accuracyM }) {
      const isImprecise = accuracyM > MAX_ARRIVAL_ACCURACY_M;
      const isInside = !isImprecise && distanceM <= arrivalRadius(accuracyM);
      consecutive = isInside ? consecutive + 1 : 0;
      return { arrived: consecutive >= REQUIRED_CONSECUTIVE_FIXES, isImprecise };
    },
    reset() {
      consecutive = 0;
    },
  };
}
