import { bearingDegrees, distanceMeters, offsetPoint, type LatLon } from '../geo';
import type { FixListener, PositionSource } from './position';

export type SimDirection = 'north' | 'east' | 'south' | 'west';

export const DIRECTION_BEARINGS: Readonly<Record<SimDirection, number>> = {
  north: 0,
  east: 90,
  south: 180,
  west: 270,
};

export type Scheduler = {
  setInterval: (callback: () => void, ms: number) => unknown;
  clearInterval: (handle: unknown) => void;
};

export const globalScheduler: Scheduler = {
  setInterval: (callback, ms) => globalThis.setInterval(callback, ms),
  clearInterval: (handle) => {
    globalThis.clearInterval(handle as ReturnType<typeof globalThis.setInterval>);
  },
};

export type SimulatorOptions = {
  start: LatLon;
  intervalMs?: number;
  accuracyM?: number;
  stepM?: number;
  now?: () => number;
  scheduler?: Scheduler;
};

export class SimulatedPositionSource implements PositionSource {
  private current: LatLon;
  private lastEmitted: LatLon;
  private timer: unknown = null;
  private listener: FixListener | null = null;
  private readonly intervalMs: number;
  private readonly accuracyM: number;
  private readonly stepM: number;
  private readonly now: () => number;
  private readonly scheduler: Scheduler;

  constructor({
    start,
    intervalMs = 1000,
    accuracyM = 10,
    stepM = 5,
    now = Date.now,
    scheduler = globalScheduler,
  }: SimulatorOptions) {
    this.current = { lat: start.lat, lon: start.lon };
    this.lastEmitted = this.current;
    this.intervalMs = intervalMs;
    this.accuracyM = accuracyM;
    this.stepM = stepM;
    this.now = now;
    this.scheduler = scheduler;
  }

  get position(): LatLon {
    return this.current;
  }

  start(onFix: FixListener): void {
    this.stop();
    this.listener = onFix;
    this.emit();
    this.timer = this.scheduler.setInterval(() => {
      this.emit();
    }, this.intervalMs);
  }

  stop(): void {
    if (this.timer !== null) {
      this.scheduler.clearInterval(this.timer);
      this.timer = null;
    }
    this.listener = null;
  }

  move(direction: SimDirection): void {
    this.current = offsetPoint(this.current, this.stepM, DIRECTION_BEARINGS[direction]);
  }

  teleportTo(point: LatLon): void {
    this.current = { lat: point.lat, lon: point.lon };
    this.lastEmitted = this.current;
  }

  private emit(): void {
    const movedM = distanceMeters(this.lastEmitted, this.current);
    const hasMoved = movedM > 0;
    const fix = {
      lat: this.current.lat,
      lon: this.current.lon,
      accuracyM: this.accuracyM,
      headingDeg: hasMoved ? bearingDegrees(this.lastEmitted, this.current) : null,
      speedMps: hasMoved ? movedM / (this.intervalMs / 1000) : 0,
      timestamp: this.now(),
    };
    this.lastEmitted = this.current;
    this.listener?.(fix);
  }
}

export { SimulatedCompassSource } from './simulator-compass';
export { attachSimulatorControls, simulatorActionForKey } from './simulator-controls';
