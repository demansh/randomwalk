import { describe, expect, it, vi } from 'vitest';
import { offsetPoint } from '../geo';
import {
  BrowserCompassSource,
  createCompassSource,
  createHeadingTracker,
  headingFromReading,
  isOrientationPermissionRequired,
  requestOrientationPermission,
  type OrientationReading,
} from './heading';
import type { PositionFix } from './position';

describe('isOrientationPermissionRequired', () => {
  it.each([
    ['absent API', undefined, false],
    ['no requestPermission', {}, false],
    ['iOS-style requestPermission', { requestPermission: () => Promise.resolve('granted') }, true],
  ])('%s → %s', (_case, orientationEvent, expected) => {
    expect(isOrientationPermissionRequired(orientationEvent)).toBe(expected);
  });
});

describe('requestOrientationPermission', () => {
  it('is not required when the API is absent', async () => {
    await expect(requestOrientationPermission(undefined)).resolves.toBe('not-required');
    await expect(requestOrientationPermission({})).resolves.toBe('not-required');
  });

  it.each([
    ['granted', 'granted'],
    ['denied', 'denied'],
  ])('maps iOS answer %s', async (answer, expected) => {
    await expect(
      requestOrientationPermission({ requestPermission: () => Promise.resolve(answer) }),
    ).resolves.toBe(expected);
  });

  it('treats a rejected or throwing request as denied', async () => {
    await expect(
      requestOrientationPermission({ requestPermission: () => Promise.reject(new Error('x')) }),
    ).resolves.toBe('denied');
    await expect(
      requestOrientationPermission({
        requestPermission: () => {
          throw new Error('not a user gesture');
        },
      }),
    ).resolves.toBe('denied');
  });
});

describe('headingFromReading', () => {
  const flat = { alpha: 90, beta: 0, gamma: 0 };

  it('prefers webkitCompassHeading on iOS', () => {
    expect(headingFromReading({ ...flat, webkitCompassHeading: 42 }, false)).toBe(42);
  });

  it('computes from Euler angles for absolute readings', () => {
    expect(headingFromReading(flat, true)).toBeCloseTo(270, 6);
    expect(headingFromReading({ ...flat, absolute: true }, false)).toBeCloseTo(270, 6);
  });

  it('ignores relative or incomplete readings', () => {
    expect(headingFromReading(flat, false)).toBeNull();
    expect(headingFromReading({ alpha: null, beta: 0, gamma: 0 }, true)).toBeNull();
  });
});

describe('BrowserCompassSource', () => {
  function fakeTarget() {
    const listeners = new Map<string, (event: OrientationReading) => void>();
    return {
      listeners,
      addEventListener: vi.fn((type: string, listener: (event: OrientationReading) => void) => {
        listeners.set(type, listener);
      }),
      removeEventListener: vi.fn((type: string) => {
        listeners.delete(type);
      }),
    };
  }

  it('listens to absolute orientation and corrects for screen rotation', () => {
    // GIVEN Android with absolute orientation and a landscape screen
    const target = fakeTarget();
    const source = new BrowserCompassSource({
      target,
      supportsAbsoluteEvent: true,
      screenAngle: () => 90,
    });
    const onHeading = vi.fn();

    // WHEN the phone reports facing north
    source.start(onHeading);
    target.listeners.get('deviceorientationabsolute')?.({ alpha: 0, beta: 0, gamma: 0 });

    // THEN the screen angle is added
    expect(onHeading).toHaveBeenCalledWith(90);
  });

  it('uses deviceorientation with webkitCompassHeading on iOS and detaches on stop', () => {
    const target = fakeTarget();
    const source = new BrowserCompassSource({
      target,
      supportsAbsoluteEvent: false,
      screenAngle: () => 0,
    });
    const onHeading = vi.fn();

    source.start(onHeading);
    target.listeners.get('deviceorientation')?.({
      alpha: 10,
      beta: 0,
      gamma: 0,
      webkitCompassHeading: 123,
    });
    target.listeners.get('deviceorientation')?.({ alpha: 10, beta: 0, gamma: 0 });
    source.stop();

    expect(onHeading).toHaveBeenCalledExactlyOnceWith(123);
    expect(target.listeners.size).toBe(0);
  });
});

describe('createCompassSource', () => {
  it('uses the simulated compass with ?sim', async () => {
    const source = await createCompassSource('?sim=40.1,44.5', undefined);

    expect(source?.constructor.name).toBe('SimulatedCompassSource');
    source?.stop();
  });

  it('returns null without a window', async () => {
    expect(await createCompassSource('', undefined)).toBeNull();
  });
});

describe('createHeadingTracker', () => {
  const START = { lat: 40.18, lon: 44.51 };
  const fixAt = (
    point: { lat: number; lon: number },
    timestamp: number,
    extra: Partial<PositionFix> = {},
  ) => ({
    ...point,
    accuracyM: 10,
    headingDeg: null,
    speedMps: null,
    timestamp,
    ...extra,
  });

  function tracker() {
    let clock = 0;
    const timers = { setTimeout: vi.fn(), clearTimeout: vi.fn() };
    const instance = createHeadingTracker({ now: () => clock, timers });
    return {
      instance,
      timers,
      advance: (ms: number) => {
        clock += ms;
      },
    };
  }

  it('uses the smoothed compass while readings are fresh', () => {
    const { instance, advance } = tracker();

    instance.updateCompass(90);
    advance(1000);

    expect(instance.getState()).toEqual({ mode: 'compass', headingDeg: 90, trend: 'same' });
  });

  it('falls back to the GPS course derived from fixes when walking without a compass', () => {
    // GIVEN no compass and fixes without speed or heading
    const { instance, advance } = tracker();

    // WHEN the user walks 12 m east in 10 s
    instance.updateFix(fixAt(START, 0));
    advance(10_000);
    instance.updateFix(fixAt(offsetPoint(START, 12, 90), 10_000));

    // THEN the derived course is used
    const state = instance.getState();
    expect(state.mode).toBe('gps-course');
    expect(state.headingDeg).toBeCloseTo(90, 1);
  });

  it('uses GPS-provided speed and heading', () => {
    const { instance } = tracker();

    instance.updateFix(fixAt(START, 0, { speedMps: 1.2, headingDeg: 45 }));

    expect(instance.getState()).toMatchObject({ mode: 'gps-course', headingDeg: 45 });
  });

  it('switches to hot-cold when standing still after the compass goes silent', () => {
    const { instance, advance } = tracker();

    instance.updateCompass(10);
    advance(2001);
    instance.updateFix(fixAt(START, 2001, { speedMps: 0 }));

    expect(instance.getState()).toEqual({ mode: 'hot-cold', headingDeg: null, trend: 'same' });
  });

  it('reports warmer when the distance to the target shrinks', () => {
    const { instance } = tracker();
    const target = offsetPoint(START, 500, 0);
    instance.setTarget(target);

    instance.updateFix(fixAt(START, 0, { speedMps: 0 }));
    instance.updateFix(fixAt(offsetPoint(START, 20, 0), 10_000, { speedMps: 0 }));

    expect(instance.getState().trend).toBe('warmer');
  });

  it('notifies at most every 100 ms with a trailing update', () => {
    // GIVEN a subscriber
    const { instance, timers, advance } = tracker();
    const listener = vi.fn();
    instance.subscribe(listener);

    // WHEN three compass readings arrive within 100 ms
    instance.updateCompass(10);
    advance(30);
    instance.updateCompass(20);
    instance.updateCompass(30);

    // THEN one update goes out now and one is scheduled for later
    expect(listener).toHaveBeenCalledOnce();
    expect(timers.setTimeout).toHaveBeenCalledOnce();
    expect(timers.setTimeout).toHaveBeenCalledWith(expect.any(Function), 70);
    const [[trailing]] = timers.setTimeout.mock.calls as [[() => void]];
    trailing();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('cancels pending updates and listeners on dispose', () => {
    const { instance, timers } = tracker();
    const listener = vi.fn();
    const unsubscribe = instance.subscribe(listener);
    timers.setTimeout.mockReturnValue(5);

    instance.updateCompass(1);
    instance.updateCompass(2);
    instance.dispose();
    unsubscribe();

    expect(timers.clearTimeout).toHaveBeenCalledWith(5);
  });
});
