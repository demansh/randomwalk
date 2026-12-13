import { button, h } from './dom';

export type NavigationViewModel = {
  distanceText: string;
  distanceLabel: string;
  rotationDeg: number | null;
  arrowLabel: string;
  statusText: string;
  trendText: string | null;
  hintText: string | null;
};

export type NavigationView = {
  element: HTMLElement;
  update: (model: NavigationViewModel) => void;
};

const ARROW_SVG =
  '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 6 L82 88 L50 70 L18 88 Z"/></svg>';

export function createNavigationView(labels: {
  reroll: string;
  giveUp: string;
  onReroll: () => void;
  onGiveUp: () => void;
}): NavigationView {
  const arrow = h('div', { class: 'arrow', role: 'img' });
  arrow.innerHTML = ARROW_SVG;
  const trend = h('p', { class: 'trend' });
  const distance = h('p', { class: 'distance', 'aria-live': 'polite' });
  const status = h('p', { class: 'status' });
  const hint = h('p', { class: 'hint' });
  const element = h(
    'section',
    { class: 'screen screen-navigation' },
    h('div', { class: 'compass-area' }, arrow, trend),
    distance,
    status,
    hint,
    h(
      'div',
      { class: 'actions' },
      button(labels.reroll, labels.onReroll, 'secondary'),
      button(labels.giveUp, labels.onGiveUp, 'secondary'),
    ),
  );

  return {
    element,
    update(model) {
      distance.textContent = model.distanceText;
      distance.setAttribute('aria-label', model.distanceLabel);
      status.textContent = model.statusText;
      arrow.hidden = model.rotationDeg === null;
      arrow.setAttribute('aria-label', model.arrowLabel);
      if (model.rotationDeg !== null) {
        arrow.style.transform = `rotate(${String(model.rotationDeg)}deg)`;
      }
      trend.hidden = model.trendText === null;
      trend.textContent = model.trendText ?? '';
      hint.hidden = model.hintText === null;
      hint.textContent = model.hintText ?? '';
    },
  };
}
