import { describe, expect, it } from 'vitest';
import { ALL_STATES, HOUR_MS, navigating, stateNamed, T0, target } from './fixtures';
import { transition } from './transition';
import type { SessionEvent, SessionState, SessionStatus } from './types';

const LATER = T0 + HOUR_MS;

describe('transition: valid', () => {
  it('START moves idle to locating with a fresh walk', () => {
    expect(transition(stateNamed('idle'), { type: 'START', radiusKm: 3 }, T0)).toEqual({
      state: 'locating',
      radiusKm: 3,
      startedAt: T0,
      offeredIds: [],
      prevBearing: null,
    });
  });

  it('LOCATED_OUT_OF_ZONE moves locating to outOfZone', () => {
    expect(transition(stateNamed('locating'), { type: 'LOCATED_OUT_OF_ZONE' }, LATER)).toEqual({
      state: 'outOfZone',
      radiusKm: 2,
    });
  });

  it('NO_CANDIDATES moves locating to noCandidates', () => {
    expect(transition(stateNamed('locating'), { type: 'NO_CANDIDATES' }, LATER)).toEqual({
      state: 'noCandidates',
      radiusKm: 2,
    });
  });

  it('TARGET_PICKED moves locating to navigating and keeps the walk history', () => {
    // GIVEN a reroll in progress with one place already offered
    const locating: SessionState = {
      state: 'locating',
      radiusKm: 2,
      startedAt: T0,
      offeredIds: ['n1'],
      prevBearing: 45,
    };

    // WHEN a new target is picked
    const next = transition(locating, { type: 'TARGET_PICKED', target: target('n2', 200) }, LATER);

    // THEN navigation starts towards it with the original start time
    expect(next).toEqual(
      navigating({ target: target('n2', 200), offeredIds: ['n1'], prevBearing: 45 }),
    );
  });

  it('REROLL adds the current target to offeredIds and remembers its bearing', () => {
    // GIVEN navigation towards n2 after n1 was already offered
    const state = navigating({ target: target('n2', 200), offeredIds: ['n1'], prevBearing: 45 });

    // WHEN the user asks for another place
    const next = transition(state, { type: 'REROLL' }, LATER);

    // THEN a new target is looked up, avoiding both places and the last direction
    expect(next).toEqual({
      state: 'locating',
      radiusKm: 2,
      startedAt: T0,
      offeredIds: ['n1', 'n2'],
      prevBearing: 200,
    });
  });

  it('REROLL does not mutate the previous offeredIds', () => {
    const offeredIds = ['n1'] as const;

    transition(navigating({ offeredIds }), { type: 'REROLL' }, LATER);

    expect(offeredIds).toEqual(['n1']);
  });

  it.each([
    ['ARRIVED', 'arrived'],
    ['GIVE_UP', 'gaveUp'],
  ] as const)('%s moves navigating to %s with the finish time', (type, expected) => {
    expect(transition(navigating(), { type }, LATER)).toEqual({
      state: expected,
      radiusKm: 2,
      startedAt: T0,
      finishedAt: LATER,
      target: target(),
    });
  });

  it.each(['locating', 'outOfZone', 'noCandidates', 'navigating', 'arrived', 'gaveUp'] as const)(
    'RESET moves %s to idle',
    (name) => {
      expect(transition(stateNamed(name), { type: 'RESET' }, LATER)).toEqual({ state: 'idle' });
    },
  );
});

describe('transition: invalid', () => {
  const EVENTS: Record<SessionEvent['type'], SessionEvent> = {
    START: { type: 'START', radiusKm: 2 },
    LOCATED_OUT_OF_ZONE: { type: 'LOCATED_OUT_OF_ZONE' },
    NO_CANDIDATES: { type: 'NO_CANDIDATES' },
    TARGET_PICKED: { type: 'TARGET_PICKED', target: target('n9') },
    REROLL: { type: 'REROLL' },
    ARRIVED: { type: 'ARRIVED' },
    GIVE_UP: { type: 'GIVE_UP' },
    RESET: { type: 'RESET' },
  };

  const ALLOWED: Record<SessionEvent['type'], readonly SessionStatus[]> = {
    START: ['idle'],
    LOCATED_OUT_OF_ZONE: ['locating'],
    NO_CANDIDATES: ['locating'],
    TARGET_PICKED: ['locating'],
    REROLL: ['navigating'],
    ARRIVED: ['navigating'],
    GIVE_UP: ['navigating'],
    RESET: ['locating', 'outOfZone', 'noCandidates', 'navigating', 'arrived', 'gaveUp'],
  };

  const invalidPairs = ALL_STATES.flatMap((state) =>
    Object.values(EVENTS)
      .filter((event) => !ALLOWED[event.type].includes(state.state))
      .map((event) => [state.state, event.type, state, event] as const),
  );

  it('covers many invalid combinations', () => {
    expect(invalidPairs.length).toBeGreaterThanOrEqual(5);
  });

  it.each(invalidPairs)(
    '%s ignores %s and returns the same object',
    (_name, _type, state, event) => {
      expect(transition(state, event, LATER)).toBe(state);
    },
  );
});
