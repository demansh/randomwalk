import { describe, expect, it, vi } from 'vitest';
import { HOUR_MS, memoryStorage, navigating, T0, target } from './fixtures';
import { SESSION_STORAGE_KEY, type SessionStorage } from './persistence';
import type { SessionState } from './types';
import { createSessionStore } from './store';

const brokenStorage: SessionStorage = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
  removeItem: () => {
    throw new Error('SecurityError');
  },
};

describe('createSessionStore', () => {
  it('starts idle with empty storage', () => {
    const store = createSessionStore({ storage: memoryStorage(), now: () => T0 });

    expect(store.getState()).toEqual({ state: 'idle' });
  });

  it('restores a fresh session from storage', () => {
    const storage = memoryStorage({ [SESSION_STORAGE_KEY]: JSON.stringify(navigating()) });

    const store = createSessionStore({ storage, now: () => T0 + HOUR_MS });

    expect(store.getState()).toEqual(navigating());
  });

  it('runs a full walk, persisting each step and notifying subscribers', () => {
    // GIVEN a store with a subscriber
    let clock = T0;
    const storage = memoryStorage();
    const store = createSessionStore({ storage, now: () => clock });
    const listener = vi.fn<(state: SessionState) => void>();
    store.subscribe(listener);

    // WHEN the user starts, gets a target and arrives
    store.dispatch({ type: 'START', radiusKm: 2 });
    store.dispatch({ type: 'TARGET_PICKED', target: target() });
    expect(JSON.parse(storage.data[SESSION_STORAGE_KEY] ?? '')).toEqual(navigating());
    clock = T0 + HOUR_MS;
    store.dispatch({ type: 'ARRIVED' });

    // THEN the final state is stored and every step was announced
    expect(store.getState()).toMatchObject({ state: 'arrived', finishedAt: T0 + HOUR_MS });
    expect(JSON.parse(storage.data[SESSION_STORAGE_KEY] ?? '')).toMatchObject({ state: 'arrived' });
    expect(listener.mock.calls.map(([state]) => state.state)).toEqual([
      'locating',
      'navigating',
      'arrived',
    ]);

    // AND reset clears storage
    store.dispatch({ type: 'RESET' });
    expect(storage.data).toEqual({});
  });

  it('ignores invalid events without notifying and reports them', () => {
    const onInvalidTransition = vi.fn();
    const store = createSessionStore({
      storage: memoryStorage(),
      now: () => T0,
      onInvalidTransition,
    });
    const listener = vi.fn();
    store.subscribe(listener);

    store.dispatch({ type: 'ARRIVED' });

    expect(store.getState()).toEqual({ state: 'idle' });
    expect(listener).not.toHaveBeenCalled();
    expect(onInvalidTransition).toHaveBeenCalledWith({ state: 'idle' }, { type: 'ARRIVED' });
  });

  it('warns in the console about invalid events in dev mode by default', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const store = createSessionStore({ storage: memoryStorage(), now: () => T0 });

    store.dispatch({ type: 'REROLL' });

    expect(warn).toHaveBeenCalledWith('Ignored session event REROLL in state idle');
    warn.mockRestore();
  });

  it('stops notifying after unsubscribe', () => {
    const store = createSessionStore({ storage: memoryStorage(), now: () => T0 });
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    unsubscribe();
    store.dispatch({ type: 'START', radiusKm: 1 });

    expect(listener).not.toHaveBeenCalled();
  });

  it('works in memory when storage is unavailable', () => {
    // GIVEN storage that throws on every call
    const store = createSessionStore({ storage: brokenStorage, now: () => T0 });

    // WHEN running through a walk
    store.dispatch({ type: 'START', radiusKm: 2 });
    store.dispatch({ type: 'TARGET_PICKED', target: target() });
    store.dispatch({ type: 'REROLL' });

    // THEN state still advances without exceptions
    expect(store.getState()).toMatchObject({
      state: 'locating',
      offeredIds: ['n1'],
      prevBearing: 45,
    });
  });
});
