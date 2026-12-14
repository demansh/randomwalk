import { describe, expect, it, vi } from 'vitest';
import {
  createAnalytics,
  GOATCOUNTER_SCRIPT_INTEGRITY,
  GOATCOUNTER_SCRIPT_URL,
  GoatCounterAnalytics,
  isTrackingAllowed,
  isValidSiteCode,
  NoopAnalytics,
  startEvent,
  type Analytics,
  type AnalyticsDependencies,
  type GoatCounterApi,
  type ScriptSpec,
} from './analytics';
import { directionModeEvent, HOT_COLD_SETTLE_MS } from './mode';

function deferredLoader() {
  let resolveLoad: () => void = () => undefined;
  let rejectLoad: (error: Error) => void = () => undefined;
  const loadScript = vi.fn<(script: ScriptSpec) => Promise<void>>(
    () =>
      new Promise<void>((resolve, reject) => {
        resolveLoad = resolve;
        rejectLoad = reject;
      }),
  );
  return {
    loadScript,
    resolve: () => {
      resolveLoad();
    },
    reject: () => {
      rejectLoad(new Error('blocked'));
    },
  };
}

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0));

function dependencies(overrides: Partial<AnalyticsDependencies> = {}): AnalyticsDependencies {
  return {
    siteCode: 'randomwalk',
    isSimulator: false,
    privacy: {},
    pagePath: '/randomwalk/',
    loadScript: vi.fn(() => Promise.resolve()),
    getCounter: () => undefined,
    ...overrides,
  };
}

describe('AnalyticsEvent type', () => {
  it('rejects arbitrary strings and coordinates at compile time', () => {
    const analytics: Analytics = new NoopAnalytics();

    // @ts-expect-error coordinates are not an analytics event
    analytics.track('lat:40.1');
    // @ts-expect-error radius must be one of the offered options
    analytics.track('start:4');
    analytics.track('start:2');
    analytics.track('mode:hot-cold');

    expect(startEvent(5)).toBe('start:5');
  });
});

describe('createAnalytics', () => {
  it.each([
    ['no site code', { siteCode: undefined }],
    ['an invalid site code', { siteCode: 'evil.com/x?' }],
    ['the simulator', { isSimulator: true }],
    ['Do Not Track', { privacy: { doNotTrack: '1' } }],
    ['Global Privacy Control', { privacy: { globalPrivacyControl: true } }],
  ])('is a no-op with %s and loads nothing', (_case, overrides) => {
    // GIVEN analytics that must stay off
    const loadScript = vi.fn(() => Promise.resolve());

    // WHEN creating and tracking
    const analytics = createAnalytics(dependencies({ ...overrides, loadScript }));
    analytics.track('reroll');

    // THEN nothing is loaded or sent
    expect(analytics).toBeInstanceOf(NoopAnalytics);
    expect(loadScript).not.toHaveBeenCalled();
  });

  it('uses GoatCounter when allowed', () => {
    expect(createAnalytics(dependencies())).toBeInstanceOf(GoatCounterAnalytics);
  });
});

describe('GoatCounterAnalytics', () => {
  it('loads the pinned script with the site endpoint and manual page views', () => {
    const loader = deferredLoader();

    new GoatCounterAnalytics({
      siteCode: 'randomwalk',
      pagePath: '/randomwalk/',
      loadScript: loader.loadScript,
      getCounter: () => undefined,
    });

    expect(loader.loadScript).toHaveBeenCalledWith({
      src: GOATCOUNTER_SCRIPT_URL,
      integrity: GOATCOUNTER_SCRIPT_INTEGRITY,
      attributes: {
        'data-goatcounter': 'https://randomwalk.goatcounter.com/count',
        'data-goatcounter-settings': '{"no_onload":true}',
      },
    });
  });

  it('queues events until the script loads, then sends the page view and events in order', async () => {
    // GIVEN a script that has not loaded yet
    const loader = deferredLoader();
    const count = vi.fn();
    const analytics = new GoatCounterAnalytics({
      siteCode: 'randomwalk',
      pagePath: '/randomwalk/',
      loadScript: loader.loadScript,
      getCounter: () => ({ count }),
    });

    // WHEN events are tracked before and after loading
    analytics.track('start:2');
    expect(count).not.toHaveBeenCalled();
    loader.resolve();
    await flushPromises();
    analytics.track('arrive');

    // THEN the page view goes first, events carry no extra data
    expect(count.mock.calls.map(([vars]) => vars as unknown)).toEqual([
      { path: '/randomwalk/' },
      { path: 'start:2', title: 'start:2', event: true },
      { path: 'arrive', title: 'arrive', event: true },
    ]);
  });

  it('drops everything quietly when the script is blocked', async () => {
    const loader = deferredLoader();
    const count = vi.fn();
    const analytics = new GoatCounterAnalytics({
      siteCode: 'randomwalk',
      pagePath: '/',
      loadScript: loader.loadScript,
      getCounter: () => ({ count }),
    });

    analytics.track('reroll');
    loader.reject();
    await flushPromises();

    expect(() => {
      analytics.track('give_up');
    }).not.toThrow();
    expect(count).not.toHaveBeenCalled();
  });

  it('stops when the counter is missing after load', async () => {
    const getCounter = vi.fn((): GoatCounterApi | undefined => undefined);
    const analytics = new GoatCounterAnalytics({
      siteCode: 'randomwalk',
      pagePath: '/',
      loadScript: () => Promise.resolve(),
      getCounter,
    });
    await flushPromises();

    analytics.track('reroll');

    expect(getCounter).toHaveBeenCalledTimes(1);
  });

  it('stops when the counter throws', async () => {
    const count = vi.fn(() => {
      throw new Error('boom');
    });
    const analytics = new GoatCounterAnalytics({
      siteCode: 'randomwalk',
      pagePath: '/',
      loadScript: () => Promise.resolve(),
      getCounter: () => ({ count }),
    });
    await flushPromises();

    expect(() => {
      analytics.track('reroll');
    }).not.toThrow();
    expect(count).toHaveBeenCalledTimes(1);
  });
});

describe('isTrackingAllowed', () => {
  it.each([
    [{}, true],
    [{ doNotTrack: '0', globalPrivacyControl: false }, true],
    [{ doNotTrack: 'unspecified' }, true],
    [{ doNotTrack: null }, true],
    [{ doNotTrack: '1' }, false],
    [{ globalPrivacyControl: true }, false],
  ])('%o → %s', (signals, expected) => {
    expect(isTrackingAllowed(signals)).toBe(expected);
  });
});

describe('isValidSiteCode', () => {
  it.each([
    ['randomwalk', true],
    ['random-walk-2', true],
    ['', false],
    ['Random', false],
    ['a.b', false],
    [undefined, false],
  ])('%s → %s', (code, expected) => {
    expect(isValidSiteCode(code)).toBe(expected);
  });
});

describe('directionModeEvent', () => {
  it('reports compass and GPS course right away', () => {
    expect(directionModeEvent('compass', 0)).toBe('mode:compass');
    expect(directionModeEvent('gps-course', 0)).toBe('mode:gps');
  });

  it('reports hot-cold only after it has settled', () => {
    expect(directionModeEvent('hot-cold', HOT_COLD_SETTLE_MS - 1)).toBeNull();
    expect(directionModeEvent('hot-cold', HOT_COLD_SETTLE_MS)).toBe('mode:hot-cold');
  });
});
