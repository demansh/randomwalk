import type { LatLon } from '../geo';
import type { SimDirection, SimulatedPositionSource } from './simulator';

export type SimulatorAction = { type: 'move'; direction: SimDirection } | { type: 'teleport' };

const KEY_ACTIONS: Readonly<Record<string, SimulatorAction>> = {
  ArrowUp: { type: 'move', direction: 'north' },
  KeyW: { type: 'move', direction: 'north' },
  ArrowRight: { type: 'move', direction: 'east' },
  KeyD: { type: 'move', direction: 'east' },
  ArrowDown: { type: 'move', direction: 'south' },
  KeyS: { type: 'move', direction: 'south' },
  ArrowLeft: { type: 'move', direction: 'west' },
  KeyA: { type: 'move', direction: 'west' },
  KeyT: { type: 'teleport' },
};

export function simulatorActionForKey(code: string): SimulatorAction | null {
  return KEY_ACTIONS[code] ?? null;
}

type KeyEventLike = Pick<KeyboardEvent, 'code' | 'altKey' | 'ctrlKey' | 'metaKey' | 'target'> & {
  preventDefault: () => void;
};

const EDITABLE_SELECTOR = 'input, textarea, select, [contenteditable]';

function isEditable(target: EventTarget | null): boolean {
  const element = target as Partial<Pick<Element, 'closest'>> | null;
  return typeof element?.closest === 'function' && element.closest(EDITABLE_SELECTOR) !== null;
}

export type SimulatorControlsOptions = {
  document: Document;
  getTarget: () => LatLon | null;
};

export function applySimulatorAction(
  simulator: Pick<SimulatedPositionSource, 'move' | 'teleportTo'>,
  action: SimulatorAction,
  getTarget: () => LatLon | null,
): void {
  if (action.type === 'move') {
    simulator.move(action.direction);
    return;
  }
  const target = getTarget();
  if (target) {
    simulator.teleportTo(target);
  }
}

export function handleSimulatorKey(
  simulator: Pick<SimulatedPositionSource, 'move' | 'teleportTo'>,
  event: KeyEventLike,
  getTarget: () => LatLon | null,
): boolean {
  if (event.altKey || event.ctrlKey || event.metaKey || isEditable(event.target)) {
    return false;
  }
  const action = simulatorActionForKey(event.code);
  if (!action) {
    return false;
  }
  event.preventDefault();
  applySimulatorAction(simulator, action, getTarget);
  return true;
}

const PANEL_BUTTONS: readonly { label: string; title: string; action: SimulatorAction }[] = [
  { label: '↑', title: 'Move north', action: { type: 'move', direction: 'north' } },
  { label: '←', title: 'Move west', action: { type: 'move', direction: 'west' } },
  { label: 'T', title: 'Teleport to target', action: { type: 'teleport' } },
  { label: '→', title: 'Move east', action: { type: 'move', direction: 'east' } },
  { label: '↓', title: 'Move south', action: { type: 'move', direction: 'south' } },
];

function createPanel(
  doc: Document,
  simulator: Pick<SimulatedPositionSource, 'move' | 'teleportTo'>,
  getTarget: () => LatLon | null,
): HTMLElement {
  const panel = doc.createElement('div');
  panel.setAttribute('data-testid', 'sim-panel');
  panel.setAttribute('aria-label', 'Position simulator');
  Object.assign(panel.style, {
    position: 'fixed',
    left: 'calc(8px + env(safe-area-inset-left))',
    bottom: 'calc(8px + env(safe-area-inset-bottom))',
    zIndex: '1000',
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 44px)',
    gap: '4px',
    padding: '4px',
    borderRadius: '8px',
    background: 'rgb(0 0 0 / 0.55)',
  });
  const gridAreas = ['2', '4', '5', '6', '8'];
  PANEL_BUTTONS.forEach(({ label, title, action }, index) => {
    const button = doc.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.title = title;
    button.setAttribute('aria-label', title);
    Object.assign(button.style, {
      width: '44px',
      height: '44px',
      gridRow: String(Math.ceil(Number(gridAreas[index]) / 3)),
      gridColumn: String(((Number(gridAreas[index]) - 1) % 3) + 1),
    });
    button.addEventListener('click', () => {
      applySimulatorAction(simulator, action, getTarget);
    });
    panel.append(button);
  });
  return panel;
}

export function attachSimulatorControls(
  simulator: Pick<SimulatedPositionSource, 'move' | 'teleportTo'>,
  { document: doc, getTarget }: SimulatorControlsOptions,
): () => void {
  const onKeyDown = (event: KeyboardEvent): void => {
    handleSimulatorKey(simulator, event, getTarget);
  };
  const panel = createPanel(doc, simulator, getTarget);
  doc.addEventListener('keydown', onKeyDown);
  doc.body.append(panel);
  return () => {
    doc.removeEventListener('keydown', onKeyDown);
    panel.remove();
  };
}
