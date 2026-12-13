import { normalizeDegrees, signedAngle } from '../geo';

export function arrowAngle(bearingToTarget: number, deviceHeading: number): number {
  return normalizeDegrees(bearingToTarget - deviceHeading);
}

export function nextRotation(previousRotation: number, targetAngle: number): number {
  return previousRotation + signedAngle(normalizeDegrees(previousRotation), targetAngle);
}
