import { normalizeDegrees, toDegrees, toRadians } from './angles';
import type { Bbox, LatLon } from './types';

export const EARTH_RADIUS_METERS = 6_371_008.8;

const METERS_PER_DEGREE_LAT = toRadians(EARTH_RADIUS_METERS);

export function distanceMeters(a: LatLon, b: LatLon): number {
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const halfDeltaLat = (lat2 - lat1) / 2;
  const halfDeltaLon = toRadians(b.lon - a.lon) / 2;
  const h =
    Math.sin(halfDeltaLat) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(halfDeltaLon) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearingDegrees(from: LatLon, to: LatLon): number {
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);
  const deltaLon = toRadians(to.lon - from.lon);
  const y = Math.sin(deltaLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(deltaLon);
  return normalizeDegrees(toDegrees(Math.atan2(y, x)));
}

export function offsetPoint(from: LatLon, distanceM: number, bearing: number): LatLon {
  const angular = distanceM / EARTH_RADIUS_METERS;
  const lat1 = toRadians(from.lat);
  const lon1 = toRadians(from.lon);
  const theta = toRadians(bearing);
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angular) + Math.cos(lat1) * Math.sin(angular) * Math.cos(theta),
  );
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(theta) * Math.sin(angular) * Math.cos(lat1),
      Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2),
    );
  return { lat: toDegrees(lat2), lon: normalizeLongitude(toDegrees(lon2)) };
}

function normalizeLongitude(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

export function isInRing(
  center: LatLon,
  point: LatLon,
  minMeters: number,
  maxMeters: number,
): boolean {
  const distance = distanceMeters(center, point);
  return distance >= minMeters && distance <= maxMeters;
}

export function isInBbox(point: LatLon, bbox: Bbox, marginMeters = 0): boolean {
  const [minLat, minLon, maxLat, maxLon] = bbox;
  const marginLat = marginMeters / METERS_PER_DEGREE_LAT;
  const marginLon = marginLat / Math.cos(toRadians(point.lat));
  return (
    point.lat >= minLat - marginLat &&
    point.lat <= maxLat + marginLat &&
    point.lon >= minLon - marginLon &&
    point.lon <= maxLon + marginLon
  );
}
