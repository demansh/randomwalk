import { isOsmId, isPoi, type OsmId } from '../poi';
import { IDLE, type SessionState, type Target } from './types';

export const SESSION_STORAGE_KEY = 'rw.session.v1';
export const SESSION_MAX_AGE_MS = 6 * 60 * 60 * 1000;

export type SessionStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const isPositiveNumber = (value: unknown): value is number => isFiniteNumber(value) && value > 0;

const isTarget = (value: unknown): value is Target =>
  isObject(value) && isPoi(value.poi) && isFiniteNumber(value.bearing);

const isOsmIdList = (value: unknown): value is OsmId[] =>
  Array.isArray(value) && value.every(isOsmId);

const isBearingOrNull = (value: unknown): value is number | null =>
  value === null || isFiniteNumber(value);

export function restorableState(value: unknown, now: number): SessionState {
  if (!isObject(value) || !isPositiveNumber(value.radiusKm) || !isFiniteNumber(value.startedAt)) {
    return IDLE;
  }
  const { radiusKm, startedAt } = value;
  const age = now - startedAt;
  if (age < 0 || age > SESSION_MAX_AGE_MS || !isTarget(value.target)) {
    return IDLE;
  }
  const { target } = value;
  switch (value.state) {
    case 'navigating':
      return isOsmIdList(value.offeredIds) && isBearingOrNull(value.prevBearing)
        ? {
            state: 'navigating',
            radiusKm,
            startedAt,
            target,
            offeredIds: value.offeredIds,
            prevBearing: value.prevBearing,
          }
        : IDLE;
    case 'arrived':
    case 'gaveUp':
      return isFiniteNumber(value.finishedAt) && value.finishedAt >= startedAt
        ? { state: value.state, radiusKm, startedAt, finishedAt: value.finishedAt, target }
        : IDLE;
    default:
      return IDLE;
  }
}

export function loadSession(storage: SessionStorage, now: number): SessionState {
  let raw: string | null;
  try {
    raw = storage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return IDLE;
  }
  if (raw === null) {
    return IDLE;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  const state = restorableState(parsed, now);
  if (state.state === 'idle') {
    removeSession(storage);
  }
  return state;
}

function removeSession(storage: SessionStorage): void {
  try {
    storage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    return;
  }
}

export function saveSession(storage: SessionStorage, state: SessionState): void {
  if (state.state === 'idle') {
    removeSession(storage);
    return;
  }
  try {
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    return;
  }
}
