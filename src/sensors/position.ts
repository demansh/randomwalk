import type { LatLon } from '../geo';
import type { SimulatedPositionSource } from './simulator';

export type PositionFix = LatLon & {
  accuracyM: number;
  headingDeg: number | null;
  speedMps: number | null;
  timestamp: number;
};

export type PositionErrorKind = 'denied' | 'unavailable' | 'timeout';

export type PositionError = {
  kind: PositionErrorKind;
  message: string;
};

export type FixListener = (fix: PositionFix) => void;
export type PositionErrorListener = (error: PositionError) => void;

export interface PositionSource {
  start(onFix: FixListener, onError: PositionErrorListener): void;
  stop(): void;
}

export type GeolocationApi = Pick<Geolocation, 'watchPosition' | 'clearWatch'>;

export const WATCH_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 2000,
  timeout: 20000,
};

const finiteOrNull = (value: number | null): number | null =>
  value !== null && Number.isFinite(value) ? value : null;

export function toFix(position: GeolocationPosition): PositionFix {
  const { coords } = position;
  return {
    lat: coords.latitude,
    lon: coords.longitude,
    accuracyM: coords.accuracy,
    headingDeg: finiteOrNull(coords.heading),
    speedMps: finiteOrNull(coords.speed),
    timestamp: position.timestamp,
  };
}

const ERROR_KINDS: Readonly<Record<number, PositionErrorKind>> = {
  1: 'denied',
  2: 'unavailable',
  3: 'timeout',
};

export function mapPositionError(
  error: Pick<GeolocationPositionError, 'code' | 'message'>,
): PositionError {
  return { kind: ERROR_KINDS[error.code] ?? 'unavailable', message: error.message };
}

export class BrowserPositionSource implements PositionSource {
  private watchId: number | null = null;

  constructor(private readonly geolocation: GeolocationApi | undefined) {}

  start(onFix: FixListener, onError: PositionErrorListener): void {
    this.stop();
    const { geolocation } = this;
    if (!geolocation) {
      queueMicrotask(() => {
        onError({ kind: 'unavailable', message: 'Geolocation API is not supported' });
      });
      return;
    }
    this.watchId = geolocation.watchPosition(
      (position) => {
        onFix(toFix(position));
      },
      (error) => {
        onError(mapPositionError(error));
      },
      WATCH_OPTIONS,
    );
  }

  stop(): void {
    if (this.watchId !== null) {
      this.geolocation?.clearWatch(this.watchId);
      this.watchId = null;
    }
  }
}

const SIM_PARAM = 'sim';

export function parseSimParam(search: string): LatLon | null {
  const value = new URLSearchParams(search).get(SIM_PARAM);
  const match = value ? /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(value) : null;
  if (!match) {
    return null;
  }
  const lat = Number(match[1]);
  const lon = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

export type PositionSourceSelection =
  | { kind: 'browser'; source: PositionSource }
  | { kind: 'simulator'; source: SimulatedPositionSource };

function browserGeolocation(): GeolocationApi | undefined {
  const geolocation: Geolocation | undefined =
    typeof navigator === 'undefined' ? undefined : navigator.geolocation;
  return geolocation;
}

export async function createPositionSource(
  search: string,
  geolocation: GeolocationApi | undefined = browserGeolocation(),
): Promise<PositionSourceSelection> {
  const simStart = parseSimParam(search);
  if (simStart) {
    const { SimulatedPositionSource } = await import('./simulator');
    return { kind: 'simulator', source: new SimulatedPositionSource({ start: simStart }) };
  }
  return { kind: 'browser', source: new BrowserPositionSource(geolocation) };
}
