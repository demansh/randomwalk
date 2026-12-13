import { describe, expect, it, vi } from 'vitest';
import {
  BrowserPositionSource,
  createPositionSource,
  mapPositionError,
  parseSimParam,
  toFix,
  WATCH_OPTIONS,
  type GeolocationApi,
} from './position';

function geolocationPosition(
  coords: Partial<GeolocationCoordinates> = {},
  timestamp = 1000,
): GeolocationPosition {
  return {
    timestamp,
    coords: {
      latitude: 40.18,
      longitude: 44.51,
      accuracy: 12,
      altitude: null,
      altitudeAccuracy: null,
      heading: 90,
      speed: 1.4,
      ...coords,
    },
  } as GeolocationPosition;
}

function fakeGeolocation() {
  let success: PositionCallback | undefined;
  let failure: PositionErrorCallback | null | undefined;
  const api = {
    watchPosition: vi.fn<GeolocationApi['watchPosition']>((onSuccess, onError) => {
      success = onSuccess;
      failure = onError;
      return 7;
    }),
    clearWatch: vi.fn<GeolocationApi['clearWatch']>(),
  };
  return {
    api,
    succeed: (position: GeolocationPosition) => success?.(position),
    fail: (code: number, message = 'boom') =>
      failure?.({ code, message } as GeolocationPositionError),
  };
}

describe('toFix', () => {
  it('converts a browser position into a fix', () => {
    expect(toFix(geolocationPosition())).toEqual({
      lat: 40.18,
      lon: 44.51,
      accuracyM: 12,
      headingDeg: 90,
      speedMps: 1.4,
      timestamp: 1000,
    });
  });

  it.each([
    ['null', null],
    ['NaN, as Safari reports when standing still', Number.NaN],
  ])('uses null for %s heading and speed', (_case, value) => {
    const fix = toFix(geolocationPosition({ heading: value, speed: value }));

    expect(fix.headingDeg).toBeNull();
    expect(fix.speedMps).toBeNull();
  });
});

describe('mapPositionError', () => {
  it.each([
    [1, 'denied'],
    [2, 'unavailable'],
    [3, 'timeout'],
    [99, 'unavailable'],
  ])('maps code %d to %s', (code, kind) => {
    expect(mapPositionError({ code, message: 'm' })).toEqual({ kind, message: 'm' });
  });
});

describe('BrowserPositionSource', () => {
  it('watches with high accuracy and forwards fixes', () => {
    // GIVEN a source over a fake geolocation API
    const geo = fakeGeolocation();
    const source = new BrowserPositionSource(geo.api);
    const onFix = vi.fn();

    // WHEN started and the browser reports a position
    source.start(onFix, vi.fn());
    geo.succeed(geolocationPosition());

    // THEN the fix is forwarded and the documented options are used
    expect(geo.api.watchPosition).toHaveBeenCalledWith(
      expect.any(Function),
      expect.any(Function),
      WATCH_OPTIONS,
    );
    expect(WATCH_OPTIONS).toEqual({ enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
    expect(onFix).toHaveBeenCalledWith(expect.objectContaining({ lat: 40.18, accuracyM: 12 }));
  });

  it('maps browser errors', () => {
    const geo = fakeGeolocation();
    const source = new BrowserPositionSource(geo.api);
    const onError = vi.fn();

    source.start(vi.fn(), onError);
    geo.fail(1, 'User denied Geolocation');

    expect(onError).toHaveBeenCalledWith({ kind: 'denied', message: 'User denied Geolocation' });
  });

  it('clears the watch on stop and only once', () => {
    const geo = fakeGeolocation();
    const source = new BrowserPositionSource(geo.api);

    source.start(vi.fn(), vi.fn());
    source.stop();
    source.stop();

    expect(geo.api.clearWatch).toHaveBeenCalledExactlyOnceWith(7);
  });

  it('clears the previous watch when started again', () => {
    const geo = fakeGeolocation();
    const source = new BrowserPositionSource(geo.api);

    source.start(vi.fn(), vi.fn());
    source.start(vi.fn(), vi.fn());

    expect(geo.api.clearWatch).toHaveBeenCalledExactlyOnceWith(7);
    expect(geo.api.watchPosition).toHaveBeenCalledTimes(2);
  });

  it('reports unavailable asynchronously when the API is missing', async () => {
    // GIVEN a browser without geolocation
    const source = new BrowserPositionSource(undefined);
    const onError = vi.fn();

    // WHEN started
    source.start(vi.fn(), onError);

    // THEN the error arrives after the current call stack
    expect(onError).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ kind: 'unavailable' }));
    expect(() => {
      source.stop();
    }).not.toThrow();
  });
});

describe('parseSimParam', () => {
  it.each([
    ['?sim=40.1777,44.5126', { lat: 40.1777, lon: 44.5126 }],
    ['?lang=ru&sim=40,44', { lat: 40, lon: 44 }],
    ['?sim=%2040.1%20,%2044.2%20', { lat: 40.1, lon: 44.2 }],
    ['?sim=-33.8688,151.2093', { lat: -33.8688, lon: 151.2093 }],
  ])('parses %s', (search, expected) => {
    expect(parseSimParam(search)).toEqual(expected);
  });

  it.each([
    '',
    '?other=1',
    '?sim=',
    '?sim=40.1',
    '?sim=a,b',
    '?sim=91,44',
    '?sim=40,181',
    '?sim=1,2,3',
  ])('rejects %j', (search) => {
    expect(parseSimParam(search)).toBeNull();
  });
});

describe('createPositionSource', () => {
  it('uses the simulator when ?sim is present', async () => {
    const selection = await createPositionSource('?sim=40.1777,44.5126', undefined);

    expect(selection.kind).toBe('simulator');
    expect(selection.kind === 'simulator' && selection.source.position).toEqual({
      lat: 40.1777,
      lon: 44.5126,
    });
  });

  it('uses the browser source otherwise', async () => {
    const geo = fakeGeolocation();

    const selection = await createPositionSource('', geo.api);
    selection.source.start(vi.fn(), vi.fn());

    expect(selection.kind).toBe('browser');
    expect(geo.api.watchPosition).toHaveBeenCalled();
  });

  it('falls back to the browser source for a malformed ?sim', async () => {
    expect((await createPositionSource('?sim=oops', undefined)).kind).toBe('browser');
  });

  it('defaults to the global navigator geolocation', async () => {
    expect((await createPositionSource('')).kind).toBe('browser');
  });
});
