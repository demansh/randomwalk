import { distanceMeters } from './distance';
import type { LatLon } from './types';

function openRing(points: readonly LatLon[]): readonly LatLon[] {
  if (points.length === 0) {
    throw new RangeError('Ring must contain at least one point');
  }
  const first = points[0];
  const last = points[points.length - 1];
  const isClosed = points.length > 1 && first?.lat === last?.lat && first?.lon === last?.lon;
  return isClosed ? points.slice(0, -1) : points;
}

export function centroid(points: readonly LatLon[]): LatLon {
  const vertices = openRing(points);
  const sum = vertices.reduce(
    (acc, point) => ({ lat: acc.lat + point.lat, lon: acc.lon + point.lon }),
    { lat: 0, lon: 0 },
  );
  return { lat: sum.lat / vertices.length, lon: sum.lon / vertices.length };
}

export function nearestPointOnRing(points: readonly LatLon[], target: LatLon): LatLon {
  const [firstVertex, ...otherVertices] = openRing(points);
  let nearest = firstVertex as LatLon;
  let nearestDistance = distanceMeters(nearest, target);
  for (const vertex of otherVertices) {
    const distance = distanceMeters(vertex, target);
    if (distance < nearestDistance) {
      nearest = vertex;
      nearestDistance = distance;
    }
  }
  return { lat: nearest.lat, lon: nearest.lon };
}
