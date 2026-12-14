import { distanceMeters, normalizeDegrees, type LatLon } from '../geo';
import {
  compassHeadingFromEuler,
  courseFromFixes,
  distanceTrend,
  MIN_COURSE_DISTANCE_M,
  selectMode,
  smoothHeading,
  TREND_WINDOW_MS,
  type DistanceSample,
  type HeadingMode,
  type Trend,
} from './heading-math';
import { parseSimParam, type PositionFix } from './position';

export type OrientationPermission = 'granted' | 'denied' | 'not-required';

type PermissionRequester = { requestPermission?: () => Promise<string> };

export function isOrientationPermissionRequired(
  orientationEvent: PermissionRequester | undefined = globalThis.DeviceOrientationEvent as
    PermissionRequester | undefined,
): boolean {
  return typeof orientationEvent?.requestPermission === 'function';
}

export function requestOrientationPermission(
  orientationEvent: PermissionRequester | undefined = globalThis.DeviceOrientationEvent as
    PermissionRequester | undefined,
): Promise<OrientationPermission> {
  const request = orientationEvent?.requestPermission;
  if (typeof request !== 'function') {
    return Promise.resolve('not-required');
  }
  try {
    return request
      .call(orientationEvent)
      .then((result): OrientationPermission => (result === 'granted' ? 'granted' : 'denied'))
      .catch((): OrientationPermission => 'denied');
  } catch {
    return Promise.resolve('denied');
  }
}

export type HeadingListener = (headingDeg: number) => void;

export interface HeadingSource {
  start(onHeading: HeadingListener): void;
  stop(): void;
}

export type OrientationReading = {
  alpha: number | null;
  beta: number | null;
  gamma: number | null;
  absolute?: boolean;
  webkitCompassHeading?: number;
};

type OrientationTarget = {
  addEventListener: (type: string, listener: (event: OrientationReading) => void) => void;
  removeEventListener: (type: string, listener: (event: OrientationReading) => void) => void;
};

export type CompassEnvironment = {
  target: OrientationTarget;
  supportsAbsoluteEvent: boolean;
  screenAngle: () => number;
};

export function headingFromReading(
  reading: OrientationReading,
  fromAbsoluteEvent: boolean,
): number | null {
  const { webkitCompassHeading, alpha, beta, gamma } = reading;
  if (typeof webkitCompassHeading === 'number' && Number.isFinite(webkitCompassHeading)) {
    return webkitCompassHeading;
  }
  const isAbsolute = fromAbsoluteEvent || reading.absolute === true;
  if (!isAbsolute || alpha === null || beta === null || gamma === null) {
    return null;
  }
  return compassHeadingFromEuler(alpha, beta, gamma);
}

export class BrowserCompassSource implements HeadingSource {
  private detach: (() => void) | null = null;

  constructor(private readonly environment: CompassEnvironment) {}

  start(onHeading: HeadingListener): void {
    this.stop();
    const { target, supportsAbsoluteEvent, screenAngle } = this.environment;
    const eventType = supportsAbsoluteEvent ? 'deviceorientationabsolute' : 'deviceorientation';
    const listener = (event: OrientationReading): void => {
      const heading = headingFromReading(event, supportsAbsoluteEvent);
      if (heading !== null) {
        onHeading(normalizeDegrees(heading + screenAngle()));
      }
    };
    target.addEventListener(eventType, listener);
    this.detach = () => {
      target.removeEventListener(eventType, listener);
    };
  }

  stop(): void {
    this.detach?.();
    this.detach = null;
  }
}

export function browserCompassEnvironment(win: Window): CompassEnvironment {
  return {
    target: win,
    supportsAbsoluteEvent: 'ondeviceorientationabsolute' in win,
    screenAngle: () => {
      const orientation = win.screen.orientation as ScreenOrientation | undefined;
      return orientation?.angle ?? 0;
    },
  };
}

export type HeadingState = {
  mode: HeadingMode;
  headingDeg: number | null;
  trend: Trend;
};

export type Timers = {
  setTimeout: (callback: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
};

const globalTimers: Timers = {
  setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
  clearTimeout: (handle) => {
    globalThis.clearTimeout(handle as ReturnType<typeof globalThis.setTimeout>);
  },
};

export type HeadingTrackerOptions = {
  now: () => number;
  throttleMs?: number;
  smoothingFactor?: number;
  timers?: Timers;
};

export type HeadingStateListener = (state: HeadingState) => void;

export type HeadingTracker = {
  updateCompass: (headingDeg: number) => void;
  updateFix: (fix: PositionFix) => void;
  setTarget: (target: LatLon | null) => void;
  getState: () => HeadingState;
  subscribe: (listener: HeadingStateListener) => () => void;
  dispose: () => void;
};

export function createHeadingTracker({
  now,
  throttleMs = 100,
  smoothingFactor = 0.2,
  timers = globalTimers,
}: HeadingTrackerOptions): HeadingTracker {
  let compassHeading: number | null = null;
  let lastCompassAt: number | null = null;
  let anchor: PositionFix | null = null;
  let derivedCourse: number | null = null;
  let speedMps: number | null = null;
  let gpsHeading: number | null = null;
  let target: LatLon | null = null;
  let history: DistanceSample[] = [];
  let lastEmitAt = Number.NEGATIVE_INFINITY;
  let pending: unknown = null;
  const listeners = new Set<HeadingStateListener>();

  const getState = (): HeadingState => {
    const selected = selectMode({ lastCompassAt, now: now(), speedMps });
    const trend = distanceTrend(history);
    if (selected === 'compass') {
      return { mode: 'compass', headingDeg: compassHeading, trend };
    }
    if (selected === 'gps-course' && gpsHeading !== null) {
      return { mode: 'gps-course', headingDeg: gpsHeading, trend };
    }
    return { mode: 'hot-cold', headingDeg: null, trend };
  };

  const notify = (): void => {
    lastEmitAt = now();
    const state = getState();
    for (const listener of listeners) {
      listener(state);
    }
  };

  const scheduleNotify = (): void => {
    if (pending !== null) {
      return;
    }
    const elapsed = now() - lastEmitAt;
    if (elapsed >= throttleMs) {
      notify();
      return;
    }
    pending = timers.setTimeout(() => {
      pending = null;
      notify();
    }, throttleMs - elapsed);
  };

  const updateMotion = (fix: PositionFix): void => {
    if (!anchor) {
      anchor = fix;
      speedMps = fix.speedMps;
      gpsHeading = fix.headingDeg;
      return;
    }
    const movedM = distanceMeters(anchor, fix);
    const elapsedS = (fix.timestamp - anchor.timestamp) / 1000;
    const derivedSpeed = elapsedS > 0 ? movedM / elapsedS : null;
    if (movedM >= MIN_COURSE_DISTANCE_M) {
      derivedCourse = courseFromFixes(anchor, fix);
      anchor = fix;
    }
    speedMps = fix.speedMps ?? derivedSpeed;
    gpsHeading = fix.headingDeg ?? derivedCourse;
  };

  return {
    updateCompass(headingDeg) {
      compassHeading = smoothHeading(compassHeading, headingDeg, smoothingFactor);
      lastCompassAt = now();
      scheduleNotify();
    },
    updateFix(fix) {
      updateMotion(fix);
      if (target) {
        history.push({ timestamp: fix.timestamp, distanceM: distanceMeters(fix, target) });
        const cutoff = fix.timestamp - 2 * TREND_WINDOW_MS;
        history = history.filter((sample) => sample.timestamp >= cutoff);
      }
      scheduleNotify();
    },
    setTarget(nextTarget) {
      target = nextTarget;
      history = [];
      scheduleNotify();
    },
    getState,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      if (pending !== null) {
        timers.clearTimeout(pending);
        pending = null;
      }
      listeners.clear();
    },
  };
}

export async function createCompassSource(
  search: string,
  win: Window | undefined = typeof window === 'undefined' ? undefined : window,
): Promise<HeadingSource | null> {
  if (parseSimParam(search)) {
    const { SimulatedCompassSource } = await import('./simulator');
    return new SimulatedCompassSource();
  }
  return win ? new BrowserCompassSource(browserCompassEnvironment(win)) : null;
}
