import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { angleDiff, distanceMeters, type LatLon } from '../geo';
import { toDegrees, toRadians } from '../geo/angles';
import { parsePoiDataset, type OsmId, type Poi } from '../poi';
import { pickTarget, type PickTargetParams } from './pick-target';
import { mulberry32 } from './random';

const CENTER: LatLon = { lat: 40.1777, lon: 44.5126 };
const EARTH_RADIUS_METERS = 6_371_008.8;

function offset(from: LatLon, distanceM: number, bearing: number): LatLon {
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
  return { lat: toDegrees(lat2), lon: toDegrees(lon2) };
}

function poiAt(id: OsmId, distanceM: number, bearing: number, score = 1): Poi {
  return {
    id,
    ...offset(CENTER, distanceM, bearing),
    category: 0,
    score,
    names: { ru: null, en: null, local: id },
  };
}

function pickedIds(params: Omit<PickTargetParams, 'random'>, runs = 200): Set<string> {
  const random = mulberry32(1);
  const ids = new Set<string>();
  for (let run = 0; run < runs; run++) {
    const result = pickTarget({ ...params, random });
    ids.add(result.kind === 'picked' ? result.poi.id : 'none');
  }
  return ids;
}

const REAL_DATASET = parsePoiDataset(
  JSON.parse(readFileSync(new URL('../../public/poi.json', import.meta.url), 'utf8')),
);

describe('pickTarget ring', () => {
  it('picks only places within R ± 0.5 km', () => {
    // GIVEN places inside the main ring and only in the fallback ring
    const items = [
      poiAt('n1', 2000, 0),
      poiAt('n2', 2400, 90),
      poiAt('n3', 1300, 180),
      poiAt('n4', 2700, 270),
    ];

    // WHEN picking many times for a 2 km walk
    const ids = pickedIds({ position: CENTER, radiusKm: 2, dataset: { items }, offeredIds: [] });

    // THEN only the main-ring places are ever chosen
    expect(ids).toEqual(new Set(['n1', 'n2']));
  });

  it('falls back to R ± 1 km only when the main ring is empty', () => {
    const items = [poiAt('n1', 2800, 0), poiAt('n2', 1100, 90), poiAt('n3', 3100, 180)];

    const ids = pickedIds({ position: CENTER, radiusKm: 2, dataset: { items }, offeredIds: [] });

    expect(ids).toEqual(new Set(['n1', 'n2']));
  });

  it('returns none when both rings are empty', () => {
    const items = [poiAt('n1', 500, 0), poiAt('n2', 3100, 90)];

    expect(
      pickTarget({
        position: CENTER,
        radiusKm: 2,
        dataset: { items },
        offeredIds: [],
        random: mulberry32(1),
      }),
    ).toEqual({ kind: 'none' });
  });

  it('never picks places closer than 300 m, even in the 1 km fallback ring', () => {
    // GIVEN a 1 km walk whose main ring [0.5, 1.5] km is empty
    const items = [poiAt('n1', 100, 0), poiAt('n2', 299, 90), poiAt('n3', 320, 180)];

    // WHEN picking many times
    const ids = pickedIds({ position: CENTER, radiusKm: 1, dataset: { items }, offeredIds: [] });

    // THEN only the place at least 300 m away is chosen
    expect(ids).toEqual(new Set(['n3']));
  });

  it('returns none when the only fallback places are closer than 300 m', () => {
    const items = [poiAt('n1', 50, 0), poiAt('n2', 250, 90)];

    const ids = pickedIds({ position: CENTER, radiusKm: 1, dataset: { items }, offeredIds: [] });

    expect(ids).toEqual(new Set(['none']));
  });

  it('returns the distance and bearing of the chosen place', () => {
    const target = poiAt('n1', 2000, 135);

    const result = pickTarget({
      position: CENTER,
      radiusKm: 2,
      dataset: { items: [target] },
      offeredIds: [],
      random: mulberry32(1),
    });

    expect(result.kind === 'picked' && result.poi).toBe(target);
    expect(result.kind === 'picked' && result.distanceM).toBeCloseTo(2000, 3);
    expect(result.kind === 'picked' && result.bearing).toBeCloseTo(135, 6);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])('rejects radius %d', (radiusKm) => {
    expect(() =>
      pickTarget({
        position: CENTER,
        radiusKm,
        dataset: { items: [] },
        offeredIds: [],
        random: Math.random,
      }),
    ).toThrow(RangeError);
  });
});

describe('pickTarget offered places', () => {
  it('never repeats offered places', () => {
    const items = [poiAt('n1', 2000, 0), poiAt('n2', 2000, 90), poiAt('n3', 2000, 180)];

    const ids = pickedIds({
      position: CENTER,
      radiusKm: 2,
      dataset: { items },
      offeredIds: ['n1', 'n3'],
    });

    expect(ids).toEqual(new Set(['n2']));
  });

  it('uses the fallback ring when every main-ring place was offered', () => {
    const items = [poiAt('n1', 2000, 0), poiAt('n2', 2800, 90)];

    const ids = pickedIds({
      position: CENTER,
      radiusKm: 2,
      dataset: { items },
      offeredIds: ['n1'],
    });

    expect(ids).toEqual(new Set(['n2']));
  });

  it('returns none when every place was offered', () => {
    const items = [poiAt('n1', 2000, 0), poiAt('n2', 2800, 90)];

    const ids = pickedIds({
      position: CENTER,
      radiusKm: 2,
      dataset: { items },
      offeredIds: new Set<OsmId>(['n1', 'n2']),
    });

    expect(ids).toEqual(new Set(['none']));
  });
});

describe('pickTarget reroll direction', () => {
  const pickWith = (bearings: number[], prevBearing?: number): Set<string> =>
    pickedIds({
      position: CENTER,
      radiusKm: 2,
      dataset: {
        items: bearings.map((bearing) => poiAt(`n${String(bearing)}` as OsmId, 2000, bearing)),
      },
      offeredIds: [],
      prevBearing,
    });

  it('chooses only places at least 90 degrees away from the previous bearing', () => {
    expect(pickWith([10, 60, 120, 200, 330], 0)).toEqual(new Set(['n120', 'n200']));
  });

  it('handles the 0/360 wrap when measuring the sector', () => {
    expect(pickWith([20, 300, 150], 350)).toEqual(new Set(['n150']));
  });

  it('relaxes the threshold to 45 degrees when nothing is 90 degrees away', () => {
    expect(pickWith([10, 60, 340], 0)).toEqual(new Set(['n60']));
  });

  it('drops the direction restriction when nothing is 45 degrees away', () => {
    expect(pickWith([10, 20, 350], 0)).toEqual(new Set(['n10', 'n20', 'n350']));
  });

  it('ignores direction on the first pick', () => {
    expect(pickWith([10, 120])).toEqual(new Set(['n10', 'n120']));
  });

  it('applies the direction rule to the fallback ring as well', () => {
    const items = [poiAt('n1', 2800, 5), poiAt('n2', 2800, 180)];

    const ids = pickedIds({
      position: CENTER,
      radiusKm: 2,
      dataset: { items },
      offeredIds: [],
      prevBearing: 0,
    });

    expect(ids).toEqual(new Set(['n2']));
  });
});

describe('pickTarget weighting', () => {
  it('picks proportionally to score', () => {
    // GIVEN two candidates with scores 1 and 3
    const items = [poiAt('n1', 2000, 0, 1), poiAt('n2', 2000, 180, 3)];
    const random = mulberry32(2026);

    // WHEN picking 10 000 times
    let highScoreCount = 0;
    for (let run = 0; run < 10_000; run++) {
      const result = pickTarget({
        position: CENTER,
        radiusKm: 2,
        dataset: { items },
        offeredIds: [],
        random,
      });
      if (result.kind === 'picked' && result.poi.id === 'n2') {
        highScoreCount++;
      }
    }

    // THEN the score-3 place wins 75% ± 2% of the time
    expect(highScoreCount / 10_000).toBeGreaterThanOrEqual(0.73);
    expect(highScoreCount / 10_000).toBeLessThanOrEqual(0.77);
  });
});

describe('pickTarget on the real dataset', () => {
  it('always respects the ring rules for 1000 random positions', () => {
    // GIVEN random positions inside the dataset bbox and random radii
    const random = mulberry32(13);
    const [minLat, minLon, maxLat, maxLon] = REAL_DATASET.bbox;
    const radii = [1, 2, 3, 5, 8];

    for (let run = 0; run < 1000; run++) {
      const position = {
        lat: minLat + random() * (maxLat - minLat),
        lon: minLon + random() * (maxLon - minLon),
      };
      const radiusKm = radii[run % radii.length] ?? 2;
      const deviations = REAL_DATASET.items
        .map((poi) => distanceMeters(position, poi))
        .filter((distance) => distance >= 300)
        .map((distance) => Math.abs(distance - radiusKm * 1000));
      const hasMainRing = deviations.some((deviation) => deviation <= 500);
      const hasFallbackRing = deviations.some((deviation) => deviation <= 1000);

      // WHEN picking a target
      const result = pickTarget({
        position,
        radiusKm,
        dataset: REAL_DATASET,
        offeredIds: [],
        random,
      });

      // THEN the result matches what the rings allow
      if (!hasFallbackRing) {
        expect(result.kind).toBe('none');
        continue;
      }
      expect(result.kind).toBe('picked');
      const deviation =
        result.kind === 'picked' ? Math.abs(result.distanceM - radiusKm * 1000) : Infinity;
      expect(deviation).toBeLessThanOrEqual(hasMainRing ? 500 : 1000);
      expect(result.kind === 'picked' && result.distanceM).toBeGreaterThanOrEqual(300);
    }
  });

  it('keeps reroll targets in another direction when possible', () => {
    const random = mulberry32(5);
    const first = pickTarget({
      position: CENTER,
      radiusKm: 2,
      dataset: REAL_DATASET,
      offeredIds: [],
      random,
    });
    expect(first.kind).toBe('picked');
    if (first.kind !== 'picked') {
      return;
    }

    const second = pickTarget({
      position: CENTER,
      radiusKm: 2,
      dataset: REAL_DATASET,
      offeredIds: [first.poi.id],
      prevBearing: first.bearing,
      random,
    });

    expect(second.kind === 'picked' && second.poi.id).not.toBe(first.poi.id);
    expect(
      second.kind === 'picked' && angleDiff(second.bearing, first.bearing),
    ).toBeGreaterThanOrEqual(90);
  });
});

describe('pickTarget performance', () => {
  const medianDurationMs = (run: () => void, iterations = 30): number => {
    const durations = Array.from({ length: iterations }, () => {
      const startedAt = performance.now();
      run();
      return performance.now() - startedAt;
    }).sort((a, b) => a - b);
    return durations[Math.floor(iterations / 2)] ?? Infinity;
  };

  it('runs under 10 ms on the real poi.json', () => {
    const random = mulberry32(3);
    const offeredIds = REAL_DATASET.items.slice(0, 50).map((poi) => poi.id);

    const duration = medianDurationMs(() =>
      pickTarget({
        position: CENTER,
        radiusKm: 3,
        dataset: REAL_DATASET,
        offeredIds,
        prevBearing: 45,
        random,
      }),
    );

    expect(duration).toBeLessThan(10);
  });

  it('runs under 10 ms on 5000 synthetic places', () => {
    const random = mulberry32(4);
    const items = Array.from({ length: 5000 }, (_, index) =>
      poiAt(
        `n${String(index)}` as OsmId,
        random() * 9000,
        random() * 360,
        1 + Math.floor(random() * 7),
      ),
    );

    const duration = medianDurationMs(() =>
      pickTarget({
        position: CENTER,
        radiusKm: 5,
        dataset: { items },
        offeredIds: [],
        prevBearing: 90,
        random,
      }),
    );

    expect(duration).toBeLessThan(10);
  });
});
