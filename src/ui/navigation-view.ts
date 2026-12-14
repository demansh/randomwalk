import { button, h } from './dom';

export type NavigationViewModel = {
  distanceText: string;
  distanceLabel: string;
  rotationDeg: number | null;
  arrowLabel: string;
  statusText: string;
  trendText: string | null;
  hintText: string | null;
  showEnableCompass: boolean;
};

export type NavigationView = {
  element: HTMLElement;
  update: (model: NavigationViewModel) => void;
};

const ARROW_SVG =
  '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 6 L82 88 L50 70 L18 88 Z"/></svg>';

export type NavigationViewLabels = {
  reroll: string;
  giveUp: string;
  enableCompass: string;
  giveUpTitle: string;
  giveUpBody: string;
  giveUpConfirm: string;
  giveUpCancel: string;
  onReroll: () => void;
  onGiveUp: () => void;
  onEnableCompass: () => void;
};

export function createNavigationView(labels: NavigationViewLabels): NavigationView {
  const arrow = h('div', { class: 'arrow', role: 'img' });
  arrow.innerHTML = ARROW_SVG;
  const trend = h('p', { class: 'trend' });
  const distance = h('p', { class: 'distance', 'aria-live': 'polite' });
  const status = h('p', { class: 'status' });
  const hint = h('p', { class: 'hint' });
  const enableCompass = button(labels.enableCompass, labels.onEnableCompass, 'primary');
  enableCompass.hidden = true;

  const actions = h('div', { class: 'actions' });
  const confirmPanel = h('div', { class: 'confirm-panel', role: 'alertdialog' });
  confirmPanel.hidden = true;

  const setConfirming = (isConfirming: boolean): void => {
    actions.hidden = isConfirming;
    confirmPanel.hidden = !isConfirming;
  };

  actions.append(
    button(labels.reroll, labels.onReroll, 'secondary'),
    button(
      labels.giveUp,
      () => {
        setConfirming(true);
      },
      'secondary',
    ),
  );
  const confirmTitleId = 'give-up-title';
  confirmPanel.setAttribute('aria-labelledby', confirmTitleId);
  confirmPanel.append(
    h('p', { class: 'confirm-title', id: confirmTitleId }, labels.giveUpTitle),
    h('p', {}, labels.giveUpBody),
    h(
      'div',
      { class: 'actions' },
      button(
        labels.giveUpCancel,
        () => {
          setConfirming(false);
        },
        'secondary',
      ),
      button(labels.giveUpConfirm, labels.onGiveUp, 'primary'),
    ),
  );

  const element = h(
    'section',
    { class: 'screen screen-navigation' },
    h('div', { class: 'compass-area' }, arrow, trend),
    distance,
    status,
    hint,
    enableCompass,
    actions,
    confirmPanel,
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
      enableCompass.hidden = !model.showEnableCompass;
    },
  };
}
