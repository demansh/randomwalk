import { IDLE, type SessionEvent, type SessionState } from './types';

export function transition(state: SessionState, event: SessionEvent, now: number): SessionState {
  switch (event.type) {
    case 'START':
      return state.state === 'idle'
        ? {
            state: 'locating',
            radiusKm: event.radiusKm,
            startedAt: now,
            offeredIds: [],
            prevBearing: null,
          }
        : state;
    case 'LOCATED_OUT_OF_ZONE':
      return state.state === 'locating' ? { state: 'outOfZone', radiusKm: state.radiusKm } : state;
    case 'NO_CANDIDATES':
      return state.state === 'locating'
        ? { state: 'noCandidates', radiusKm: state.radiusKm }
        : state;
    case 'TARGET_PICKED':
      return state.state === 'locating'
        ? {
            state: 'navigating',
            radiusKm: state.radiusKm,
            startedAt: state.startedAt,
            target: event.target,
            offeredIds: state.offeredIds,
            prevBearing: state.prevBearing,
          }
        : state;
    case 'REROLL':
      return state.state === 'navigating'
        ? {
            state: 'locating',
            radiusKm: state.radiusKm,
            startedAt: state.startedAt,
            offeredIds: [...state.offeredIds, state.target.poi.id],
            prevBearing: state.target.bearing,
          }
        : state;
    case 'ARRIVED':
    case 'GIVE_UP':
      return state.state === 'navigating'
        ? {
            state: event.type === 'ARRIVED' ? 'arrived' : 'gaveUp',
            radiusKm: state.radiusKm,
            startedAt: state.startedAt,
            finishedAt: now,
            target: state.target,
          }
        : state;
    case 'RESET':
      return state.state === 'idle' ? state : IDLE;
  }
}
