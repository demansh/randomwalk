import type { OsmId, Poi } from '../poi';

export type Target = {
  poi: Poi;
  bearing: number;
};

export type IdleState = { state: 'idle' };

export type LocatingState = {
  state: 'locating';
  radiusKm: number;
  startedAt: number;
  offeredIds: readonly OsmId[];
  prevBearing: number | null;
};

export type OutOfZoneState = { state: 'outOfZone'; radiusKm: number };

export type NoCandidatesState = { state: 'noCandidates'; radiusKm: number };

export type NavigatingState = {
  state: 'navigating';
  radiusKm: number;
  startedAt: number;
  target: Target;
  offeredIds: readonly OsmId[];
  prevBearing: number | null;
};

export type FinishedState = {
  state: 'arrived' | 'gaveUp';
  radiusKm: number;
  startedAt: number;
  finishedAt: number;
  target: Target;
};

export type SessionState =
  IdleState | LocatingState | OutOfZoneState | NoCandidatesState | NavigatingState | FinishedState;

export type SessionStatus = SessionState['state'];

export type SessionEvent =
  | { type: 'START'; radiusKm: number }
  | { type: 'LOCATED_OUT_OF_ZONE' }
  | { type: 'NO_CANDIDATES' }
  | { type: 'TARGET_PICKED'; target: Target }
  | { type: 'REROLL' }
  | { type: 'ARRIVED' }
  | { type: 'GIVE_UP' }
  | { type: 'RESET' };

export const IDLE: IdleState = Object.freeze({ state: 'idle' });
