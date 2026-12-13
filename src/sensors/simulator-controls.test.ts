import { describe, expect, it, vi } from 'vitest';
import { handleSimulatorKey, simulatorActionForKey } from './simulator-controls';

const TARGET = { lat: 40.191, lon: 44.5153 };

const fakeSimulator = () => ({
  position: { move: vi.fn(), teleportTo: vi.fn() },
  compass: { rotate: vi.fn(), toggle: vi.fn() },
});

function keyEvent(code: string, overrides: Partial<KeyboardEvent> = {}) {
  return {
    code,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    target: null,
    preventDefault: vi.fn(),
    ...overrides,
  };
}

describe('simulatorActionForKey', () => {
  it.each([
    ['ArrowUp', 'north'],
    ['KeyW', 'north'],
    ['ArrowRight', 'east'],
    ['KeyD', 'east'],
    ['ArrowDown', 'south'],
    ['KeyS', 'south'],
    ['ArrowLeft', 'west'],
    ['KeyA', 'west'],
  ])('maps %s to moving %s', (code, direction) => {
    expect(simulatorActionForKey(code)).toEqual({ type: 'move', direction });
  });

  it('maps T to teleport', () => {
    expect(simulatorActionForKey('KeyT')).toEqual({ type: 'teleport' });
  });

  it.each([
    ['KeyQ', { type: 'rotate', deltaDeg: -15 }],
    ['KeyE', { type: 'rotate', deltaDeg: 15 }],
    ['KeyC', { type: 'toggleCompass' }],
  ])('maps %s to a compass action', (code, action) => {
    expect(simulatorActionForKey(code)).toEqual(action);
  });

  it('ignores other keys', () => {
    expect(simulatorActionForKey('KeyX')).toBeNull();
  });
});

describe('handleSimulatorKey', () => {
  it('moves and prevents page scrolling for arrows', () => {
    // GIVEN the simulator and an arrow key press
    const simulator = fakeSimulator();
    const event = keyEvent('ArrowUp');

    // WHEN handling it
    const handled = handleSimulatorKey(simulator, event, () => TARGET);

    // THEN the simulator moves and the browser does not scroll
    expect(handled).toBe(true);
    expect(simulator.position.move).toHaveBeenCalledWith('north');
    expect(event.preventDefault).toHaveBeenCalled();
  });

  it('teleports to the current target on T', () => {
    const simulator = fakeSimulator();

    handleSimulatorKey(simulator, keyEvent('KeyT'), () => TARGET);

    expect(simulator.position.teleportTo).toHaveBeenCalledWith(TARGET);
  });

  it('does nothing on T without a target', () => {
    const simulator = fakeSimulator();

    handleSimulatorKey(simulator, keyEvent('KeyT'), () => null);

    expect(simulator.position.teleportTo).not.toHaveBeenCalled();
  });

  it.each([{ altKey: true }, { ctrlKey: true }, { metaKey: true }])(
    'leaves browser shortcuts alone (%o)',
    (modifiers) => {
      const simulator = fakeSimulator();
      const event = keyEvent('KeyW', modifiers);

      expect(handleSimulatorKey(simulator, event, () => TARGET)).toBe(false);
      expect(simulator.position.move).not.toHaveBeenCalled();
      expect(event.preventDefault).not.toHaveBeenCalled();
    },
  );

  it('ignores typing in editable fields', () => {
    const simulator = fakeSimulator();
    const input = { closest: vi.fn(() => ({})) } as unknown as EventTarget;

    expect(handleSimulatorKey(simulator, keyEvent('KeyW', { target: input }), () => TARGET)).toBe(
      false,
    );
    expect(simulator.position.move).not.toHaveBeenCalled();
  });

  it('handles keys on non-editable elements', () => {
    const simulator = fakeSimulator();
    const button = { closest: vi.fn(() => null) } as unknown as EventTarget;

    expect(handleSimulatorKey(simulator, keyEvent('KeyD', { target: button }), () => TARGET)).toBe(
      true,
    );
  });

  it('rotates and toggles the simulated compass', () => {
    const simulator = fakeSimulator();

    handleSimulatorKey(simulator, keyEvent('KeyE'), () => TARGET);
    handleSimulatorKey(simulator, keyEvent('KeyC'), () => TARGET);

    expect(simulator.compass.rotate).toHaveBeenCalledWith(15);
    expect(simulator.compass.toggle).toHaveBeenCalledOnce();
  });

  it('ignores unmapped keys', () => {
    const simulator = fakeSimulator();
    const event = keyEvent('Enter');

    expect(handleSimulatorKey(simulator, event, () => TARGET)).toBe(false);
    expect(event.preventDefault).not.toHaveBeenCalled();
  });
});
