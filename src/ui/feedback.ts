type WakeLockSentinelLike = { release: () => Promise<void> };
type WakeLockNavigator = {
  wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
};

export type WakeLock = {
  acquire: () => void;
  release: () => void;
  reacquireIfWanted: () => void;
};

export function createWakeLock(nav: Navigator): WakeLock {
  const api = (nav as WakeLockNavigator).wakeLock;
  let sentinel: WakeLockSentinelLike | null = null;
  let wanted = false;

  const request = (): void => {
    if (!api || sentinel) {
      return;
    }
    api
      .request('screen')
      .then((acquired) => {
        if (wanted) {
          sentinel = acquired;
        } else {
          void acquired.release();
        }
      })
      .catch(() => undefined);
  };

  return {
    acquire() {
      wanted = true;
      request();
    },
    release() {
      wanted = false;
      const current = sentinel;
      sentinel = null;
      void current?.release().catch(() => undefined);
    },
    reacquireIfWanted() {
      if (wanted) {
        sentinel = null;
        request();
      }
    },
  };
}

type AudioContextConstructor = new () => AudioContext;

export type ArrivalSignal = {
  unlock: () => void;
  play: () => void;
};

export function createArrivalSignal(win: Window): ArrivalSignal {
  let context: AudioContext | null = null;

  return {
    unlock() {
      try {
        const audioWindow = win as unknown as {
          AudioContext?: AudioContextConstructor;
          webkitAudioContext?: AudioContextConstructor;
        };
        const Ctor = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;
        context ??= Ctor ? new Ctor() : null;
        void context?.resume().catch(() => undefined);
      } catch {
        context = null;
      }
    },
    play() {
      if ('vibrate' in win.navigator) {
        win.navigator.vibrate([200, 100, 200]);
      }
      if (!context) {
        return;
      }
      const startAt = context.currentTime;
      for (const offset of [0, 0.25]) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.value = 880;
        gain.gain.setValueAtTime(0.2, startAt + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, startAt + offset + 0.2);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(startAt + offset);
        oscillator.stop(startAt + offset + 0.2);
      }
    },
  };
}
