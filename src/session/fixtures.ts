import type { Poi } from '../poi';
import type { SessionStorage } from './persistence';
import type { NavigatingState, SessionState, Target } from './types';

export const HOUR_MS = 60 * 60 * 1000;
export const T0 = Date.UTC(2026, 11, 13, 10, 0, 0);

export const poi = (id: Poi['id'] = 'n1'): Poi => ({
  id,
  lat: 40.18,
  lon: 44.51,
  category: 3,
  kind: null,
  score: 2,
  names: { ru: 'Кафе', en: 'Cafe', local: null },
});

export const target = (id: Poi['id'] = 'n1', bearing = 45): Target => ({ poi: poi(id), bearing });

export const navigating = (overrides: Partial<NavigatingState> = {}): NavigatingState => ({
  state: 'navigating',
  radiusKm: 2,
  startedAt: T0,
  target: target(),
  offeredIds: [],
  prevBearing: null,
  ...overrides,
});

export const ALL_STATES: readonly SessionState[] = [
  { state: 'idle' },
  { state: 'locating', radiusKm: 2, startedAt: T0, offeredIds: [], prevBearing: null },
  { state: 'outOfZone', radiusKm: 2 },
  { state: 'noCandidates', radiusKm: 2 },
  navigating(),
  { state: 'arrived', radiusKm: 2, startedAt: T0, finishedAt: T0 + HOUR_MS, target: target() },
  { state: 'gaveUp', radiusKm: 2, startedAt: T0, finishedAt: T0 + HOUR_MS, target: target() },
];

export const stateNamed = (name: SessionState['state']): SessionState => {
  const found = ALL_STATES.find((state) => state.state === name);
  if (!found) {
    throw new Error(`No fixture for ${name}`);
  }
  return found;
};

export function memoryStorage(initial: Record<string, string> = {}): SessionStorage & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      Reflect.deleteProperty(data, key);
    },
  };
}
