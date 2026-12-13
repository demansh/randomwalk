import { describe, expect, it, vi } from 'vitest';
import { bearingDegrees, distanceMeters } from '../geo';
import type { PositionFix } from './position';
import { SimulatedPositionSource, type Scheduler, type SimDirection } from './simulator';

const START = { lat: 40.1777, lon: 44.5126 };

function manualScheduler() {
  const callbacks = new Map<number, () => void>();
  let nextHandle = 1;
  const scheduler: Scheduler = {
    setInterval: vi.fn((callback: () => void) => {
      const handle = nextHandle++;
      callbacks.set(handle, callback);
      return handle;
    }),
    clearInterval: vi.fn((handle: unknown) => {
      callbacks.delete(handle as number);
    }),
  };
  return {
    scheduler,
    tick: () => {
      for (const callback of callbacks.values()) {
        callback();
      }
    },
    active: () => callbacks.size,
  };
}

function startedSimulator() {
  const timers = manualScheduler();
  let clock = 1000;
  const simulator = new SimulatedPositionSource({
    start: START,
    scheduler: timers.scheduler,
    now: () => clock,
  });
  const fixes: PositionFix[] = [];
  simulator.start((fix) => fixes.push(fix));
  const tick = () => {
    clock += 1000;
    timers.tick();
    return fixes[fixes.length - 1];
  };
  return { simulator, fixes, tick, timers };
}

describe('SimulatedPositionSource', () => {
  it('emits the start point immediately and then once per interval', () => {
    // GIVEN a started simulator
    const { fixes, tick, timers } = startedSimulator();

    // WHEN a second passes
    tick();

    // THEN there is an immediate fix plus one per tick, 10 m accurate, standing still
    expect(timers.scheduler.setInterval).toHaveBeenCalledWith(expect.any(Function), 1000);
    expect(fixes).toEqual([
      { ...START, accuracyM: 10, headingDeg: null, speedMps: 0, timestamp: 1000 },
      { ...START, accuracyM: 10, headingDeg: null, speedMps: 0, timestamp: 2000 },
    ]);
  });

  it.each([
    ['north', 0],
    ['east', 90],
    ['south', 180],
    ['west', 270],
  ] as [SimDirection, number][])('moves 5 m %s per command', (direction, bearing) => {
    // GIVEN a started simulator
    const { simulator, tick } = startedSimulator();

    // WHEN moving once and waiting for the next fix
    simulator.move(direction);
    const fix = tick();

    // THEN the fix is 5 ± 0.1 m away in that direction
    expect(fix).toBeDefined();
    const moved = fix ?? START;
    expect(Math.abs(distanceMeters(START, moved) - 5)).toBeLessThanOrEqual(0.1);
    expect(bearingDegrees(START, moved)).toBeCloseTo(bearing, 1);
  });

  it('reports speed and course after moving and stops reporting them when idle', () => {
    const { simulator, tick } = startedSimulator();

    simulator.move('east');
    simulator.move('east');
    const moving = tick();
    const standing = tick();

    expect(moving?.speedMps).toBeCloseTo(10, 3);
    expect(moving?.headingDeg).toBeCloseTo(90, 1);
    expect(standing?.speedMps).toBe(0);
    expect(standing?.headingDeg).toBeNull();
  });

  it('teleports to a point without reporting a jump as movement', () => {
    const { simulator, tick } = startedSimulator();
    const target = { lat: 40.191, lon: 44.5153 };

    simulator.teleportTo(target);
    const fix = tick();

    expect(fix).toMatchObject({ ...target, speedMps: 0, headingDeg: null });
    expect(simulator.position).toEqual(target);
  });

  it('stops emitting after stop', () => {
    const { simulator, fixes, tick, timers } = startedSimulator();

    simulator.stop();
    tick();

    expect(fixes).toHaveLength(1);
    expect(timers.active()).toBe(0);
  });

  it('replaces the timer and listener when started again', () => {
    const { simulator, fixes, tick, timers } = startedSimulator();
    const secondListener = vi.fn();

    simulator.start(secondListener);
    tick();

    expect(timers.active()).toBe(1);
    expect(fixes).toHaveLength(1);
    expect(secondListener).toHaveBeenCalledTimes(2);
  });

  it('uses real timers by default', () => {
    vi.useFakeTimers();
    const simulator = new SimulatedPositionSource({ start: START });
    const onFix = vi.fn();

    simulator.start(onFix);
    vi.advanceTimersByTime(3000);
    simulator.stop();
    vi.advanceTimersByTime(3000);

    expect(onFix).toHaveBeenCalledTimes(4);
    vi.useRealTimers();
  });
});
