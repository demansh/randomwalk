import { loadSession, saveSession, type SessionStorage } from './persistence';
import { transition } from './transition';
import type { SessionEvent, SessionState } from './types';

export type SessionListener = (state: SessionState) => void;

export type InvalidTransitionHandler = (state: SessionState, event: SessionEvent) => void;

export type SessionStoreDependencies = {
  storage: SessionStorage;
  now: () => number;
  onInvalidTransition?: InvalidTransitionHandler;
};

export type SessionStore = {
  getState: () => SessionState;
  dispatch: (event: SessionEvent) => void;
  subscribe: (listener: SessionListener) => () => void;
};

const warnInDev: InvalidTransitionHandler = (state, event) => {
  if (import.meta.env.DEV) {
    console.warn(`Ignored session event ${event.type} in state ${state.state}`);
  }
};

export function createSessionStore({
  storage,
  now,
  onInvalidTransition = warnInDev,
}: SessionStoreDependencies): SessionStore {
  let current = loadSession(storage, now());
  const listeners = new Set<SessionListener>();

  return {
    getState: () => current,
    dispatch(event) {
      const next = transition(current, event, now());
      if (next === current) {
        onInvalidTransition(current, event);
        return;
      }
      current = next;
      saveSession(storage, current);
      for (const listener of listeners) {
        listener(current);
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
