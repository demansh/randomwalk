import { describe, expect, it, vi } from 'vitest';
import { SimulatedCompassSource } from './simulator-compass';

function manualScheduler() {
  let callback: (() => void) | null = null;
  return {
    scheduler: {
      setInterval: vi.fn((next: () => void) => {
        callback = next;
        return 1;
      }),
      clearInterval: vi.fn(() => {
        callback = null;
      }),
    },
    tick: () => callback?.(),
  };
}

describe('SimulatedCompassSource', () => {
  it('emits the heading, rotates and can be switched off', () => {
    // GIVEN a started simulated compass
    const timers = manualScheduler();
    const compass = new SimulatedCompassSource(timers.scheduler);
    const onHeading = vi.fn();
    compass.start(onHeading);

    // WHEN rotating left and then disabling it
    compass.rotate(-15);
    timers.tick();
    compass.toggle();
    timers.tick();

    // THEN headings stop while disabled
    expect(onHeading.mock.calls).toEqual([[0], [345]]);
    expect(compass.headingDeg).toBe(345);
    expect(compass.isEnabled).toBe(false);
  });

  it('stops the timer', () => {
    const timers = manualScheduler();
    const compass = new SimulatedCompassSource(timers.scheduler);
    compass.start(vi.fn());

    compass.stop();
    compass.stop();

    expect(timers.scheduler.clearInterval).toHaveBeenCalledOnce();
  });
});
