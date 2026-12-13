import type { LatLon } from '../geo';
import type { SimDirection, SimulatedPositionSource } from './simulator';
import { SIM_ROTATION_STEP_DEG, type SimulatedCompassSource } from './simulator-compass';

export type SimulatorAction =
  | { type: 'move'; direction: SimDirection }
  | { type: 'teleport' }
  | { type: 'rotate'; deltaDeg: number }
  | { type: 'toggleCompass' };

export type SimulatorDevices = {
  position: Pick<SimulatedPositionSource, 'move' | 'teleportTo'>;
  compass: Pick<SimulatedCompassSource, 'rotate' | 'toggle'>;
};

const ROTATE_LEFT: SimulatorAction = { type: 'rotate', deltaDeg: -SIM_ROTATION_STEP_DEG };
const ROTATE_RIGHT: SimulatorAction = { type: 'rotate', deltaDeg: SIM_ROTATION_STEP_DEG };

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
  KeyQ: ROTATE_LEFT,
  KeyE: ROTATE_RIGHT,
  KeyC: { type: 'toggleCompass' },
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

export function applySimulatorAction(
  devices: SimulatorDevices,
  action: SimulatorAction,
  getTarget: () => LatLon | null,
): void {
  switch (action.type) {
    case 'move':
      devices.position.move(action.direction);
      return;
    case 'teleport': {
      const target = getTarget();
      if (target) {
        devices.position.teleportTo(target);
      }
      return;
    }
    case 'rotate':
      devices.compass.rotate(action.deltaDeg);
      return;
    case 'toggleCompass':
      devices.compass.toggle();
      return;
  }
}

export function handleSimulatorKey(
  devices: SimulatorDevices,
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
  applySimulatorAction(devices, action, getTarget);
  return true;
}

const PANEL_BUTTONS: readonly {
  label: string;
  title: string;
  row: number;
  column: number;
  action: SimulatorAction;
}[] = [
  { label: '↺', title: 'Rotate left', row: 1, column: 1, action: ROTATE_LEFT },
  {
    label: '↑',
    title: 'Move north',
    row: 1,
    column: 2,
    action: { type: 'move', direction: 'north' },
  },
  { label: '↻', title: 'Rotate right', row: 1, column: 3, action: ROTATE_RIGHT },
  {
    label: '←',
    title: 'Move west',
    row: 2,
    column: 1,
    action: { type: 'move', direction: 'west' },
  },
  { label: 'T', title: 'Teleport to target', row: 2, column: 2, action: { type: 'teleport' } },
  {
    label: '→',
    title: 'Move east',
    row: 2,
    column: 3,
    action: { type: 'move', direction: 'east' },
  },
  { label: 'C', title: 'Toggle compass', row: 3, column: 1, action: { type: 'toggleCompass' } },
  {
    label: '↓',
    title: 'Move south',
    row: 3,
    column: 2,
    action: { type: 'move', direction: 'south' },
  },
];

function createPanel(
  doc: Document,
  devices: SimulatorDevices,
  getTarget: () => LatLon | null,
): HTMLElement {
  const panel = doc.createElement('div');
  panel.setAttribute('aria-label', 'Position simulator');
  Object.assign(panel.style, {
    position: 'fixed',
    left: 'calc(8px + env(safe-area-inset-left))',
    top: 'calc(8px + env(safe-area-inset-top))',
    zIndex: '1000',
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 44px)',
    gap: '4px',
    padding: '4px',
    borderRadius: '8px',
    background: 'rgb(0 0 0 / 0.55)',
  });
  for (const { label, title, row, column, action } of PANEL_BUTTONS) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.title = title;
    button.setAttribute('aria-label', title);
    Object.assign(button.style, {
      width: '44px',
      height: '44px',
      gridRow: String(row),
      gridColumn: String(column),
    });
    button.addEventListener('click', () => {
      applySimulatorAction(devices, action, getTarget);
    });
    panel.append(button);
  }
  return panel;
}

export type SimulatorControlsOptions = {
  document: Document;
  getTarget: () => LatLon | null;
};

export function attachSimulatorControls(
  devices: SimulatorDevices,
  { document: doc, getTarget }: SimulatorControlsOptions,
): () => void {
  const onKeyDown = (event: KeyboardEvent): void => {
    handleSimulatorKey(devices, event, getTarget);
  };
  const panel = createPanel(doc, devices, getTarget);
  doc.addEventListener('keydown', onKeyDown);
  doc.body.append(panel);
  return () => {
    doc.removeEventListener('keydown', onKeyDown);
    panel.remove();
  };
}
