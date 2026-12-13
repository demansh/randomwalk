import { describe, expect, it } from 'vitest';
import { HOUR_MS, memoryStorage, navigating, stateNamed, T0, target } from './fixtures';
import {
  loadSession,
  restorableState,
  saveSession,
  SESSION_STORAGE_KEY,
  type SessionStorage,
} from './persistence';

const stored = (value: unknown) => memoryStorage({ [SESSION_STORAGE_KEY]: JSON.stringify(value) });

describe('restorableState', () => {
  it('restores a fresh navigating session', () => {
    const state = navigating({ offeredIds: ['n5'], prevBearing: 30 });

    expect(restorableState(state, T0 + 5 * HOUR_MS)).toEqual(state);
  });

  it.each(['arrived', 'gaveUp'] as const)('restores a fresh %s session', (name) => {
    const state = stateNamed(name);

    expect(restorableState(state, T0 + 2 * HOUR_MS)).toEqual(state);
  });

  it('drops sessions older than 6 hours', () => {
    expect(restorableState(navigating(), T0 + 6 * HOUR_MS + 1)).toEqual({ state: 'idle' });
  });

  it('keeps a session exactly 6 hours old', () => {
    expect(restorableState(navigating(), T0 + 6 * HOUR_MS).state).toBe('navigating');
  });

  it('drops sessions from the future', () => {
    expect(restorableState(navigating(), T0 - 1)).toEqual({ state: 'idle' });
  });

  it.each(['locating', 'outOfZone', 'noCandidates', 'idle'] as const)(
    'does not restore transient state %s',
    (name) => {
      expect(restorableState(stateNamed(name), T0)).toEqual({ state: 'idle' });
    },
  );

  it.each([
    ['null', null],
    ['an array', []],
    ['a string', 'navigating'],
    ['an unknown state', { ...navigating(), state: 'flying' }],
    ['a missing radius', { ...navigating(), radiusKm: undefined }],
    ['a negative radius', { ...navigating(), radiusKm: -1 }],
    ['a string startedAt', { ...navigating(), startedAt: '2026-12-13' }],
    ['a missing target', { ...navigating(), target: null }],
    ['a broken poi', { ...navigating(), target: { poi: { id: 'n1' }, bearing: 1 } }],
    ['a broken bearing', { ...navigating(), target: { ...target(), bearing: 'north' } }],
    ['bad offeredIds', { ...navigating(), offeredIds: ['x1'] }],
    ['non-array offeredIds', { ...navigating(), offeredIds: 'n1' }],
    ['a bad prevBearing', { ...navigating(), prevBearing: 'west' }],
    ['a finish before start', { ...stateNamed('arrived'), finishedAt: T0 - 1 }],
    ['a missing finish', { ...stateNamed('gaveUp'), finishedAt: undefined }],
  ])('rejects %s', (_case, value) => {
    expect(restorableState(value, T0)).toEqual({ state: 'idle' });
  });
});

describe('loadSession', () => {
  it('returns idle when nothing is stored', () => {
    expect(loadSession(memoryStorage(), T0)).toEqual({ state: 'idle' });
  });

  it('restores a stored session and keeps the key', () => {
    // GIVEN a navigation session saved an hour ago
    const storage = stored(navigating());

    // WHEN the page reloads
    const state = loadSession(storage, T0 + HOUR_MS);

    // THEN navigation continues and the data stays
    expect(state).toEqual(navigating());
    expect(storage.data[SESSION_STORAGE_KEY]).toBeDefined();
  });

  it('removes the key when the session is stale', () => {
    const storage = stored(navigating());

    loadSession(storage, T0 + 7 * HOUR_MS);

    expect(storage.data).toEqual({});
  });

  it('survives non-JSON garbage and removes it', () => {
    const storage = memoryStorage({ [SESSION_STORAGE_KEY]: '{not json' });

    expect(loadSession(storage, T0)).toEqual({ state: 'idle' });
    expect(storage.data).toEqual({});
  });

  it('survives foreign data and removes it', () => {
    const storage = stored({ hello: 'world' });

    expect(loadSession(storage, T0)).toEqual({ state: 'idle' });
    expect(storage.data).toEqual({});
  });

  it('returns idle when storage throws', () => {
    const storage: SessionStorage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => undefined,
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };

    expect(loadSession(storage, T0)).toEqual({ state: 'idle' });
  });

  it('does not throw when removing stale data fails', () => {
    const storage = {
      ...stored({ broken: true }),
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };

    expect(loadSession(storage, T0)).toEqual({ state: 'idle' });
  });
});

describe('saveSession', () => {
  it('stores non-idle states as JSON', () => {
    const storage = memoryStorage();

    saveSession(storage, navigating());

    expect(JSON.parse(storage.data[SESSION_STORAGE_KEY] ?? '')).toEqual(navigating());
  });

  it('removes the key for idle', () => {
    const storage = stored(navigating());

    saveSession(storage, { state: 'idle' });

    expect(storage.data).toEqual({});
  });

  it('ignores quota errors', () => {
    const storage = {
      ...memoryStorage(),
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };

    expect(() => {
      saveSession(storage, navigating());
    }).not.toThrow();
  });
});
