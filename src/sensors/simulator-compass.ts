import { normalizeDegrees } from '../geo';
import type { HeadingListener, HeadingSource } from './heading';
import { globalScheduler, type Scheduler } from './simulator';

export const SIM_ROTATION_STEP_DEG = 15;
export const SIM_COMPASS_INTERVAL_MS = 200;

export class SimulatedCompassSource implements HeadingSource {
  private heading = 0;
  private enabled = true;
  private timer: unknown = null;
  private listener: HeadingListener | null = null;

  constructor(
    private readonly scheduler: Scheduler = globalScheduler,
    private readonly intervalMs: number = SIM_COMPASS_INTERVAL_MS,
  ) {}

  get headingDeg(): number {
    return this.heading;
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  start(onHeading: HeadingListener): void {
    this.stop();
    this.listener = onHeading;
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

  rotate(deltaDeg: number): void {
    this.heading = normalizeDegrees(this.heading + deltaDeg);
  }

  toggle(): void {
    this.enabled = !this.enabled;
  }

  private emit(): void {
    if (this.enabled) {
      this.listener?.(this.heading);
    }
  }
}
