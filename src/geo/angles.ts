const FULL_TURN = 360;
const HALF_TURN = 180;

export function normalizeDegrees(degrees: number): number {
  const remainder = degrees % FULL_TURN;
  const normalized = remainder < 0 ? remainder + FULL_TURN : remainder + 0;
  return normalized === FULL_TURN ? 0 : normalized;
}

export function signedAngle(from: number, to: number): number {
  const delta = normalizeDegrees(to - from);
  return delta > HALF_TURN ? delta - FULL_TURN : delta;
}

export function angleDiff(a: number, b: number): number {
  return Math.abs(signedAngle(a, b));
}

export function toRadians(degrees: number): number {
  return (degrees * Math.PI) / HALF_TURN;
}

export function toDegrees(radians: number): number {
  return (radians * HALF_TURN) / Math.PI;
}
