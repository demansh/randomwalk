import { createBrowserAnalytics, directionModeEvent, startEvent } from '../analytics';
import { bearingDegrees, distanceMeters, formatDistance } from '../geo';
import { createI18n, placeName, placeTypeLabel, type I18n } from '../i18n';
import { arrowAngle, createArrivalDetector, nextRotation } from '../navigation';
import { pickTarget } from '../picker';
import {
  isInCoverage,
  loadPoiDataset,
  loadPoiDetails,
  type OsmId,
  type PoiDataset,
  type PoiDetails,
} from '../poi';
import {
  createCompassSource,
  createHeadingTracker,
  createPositionSource,
  isOrientationPermissionRequired,
  requestOrientationPermission,
  type HeadingSource,
  type PositionError,
  type PositionFix,
  type PositionSourceSelection,
} from '../sensors';
import {
  createSessionStore,
  DEFAULT_RADIUS_KM,
  isRadiusKm,
  RADIUS_OPTIONS_KM,
  type RadiusKm,
  type SessionState,
  type SessionStore,
} from '../session';
import { button, h, link } from './dom';
import { createArrivalSignal, createWakeLock } from './feedback';
import { createNavigationView, type NavigationView } from './navigation-view';
import { placeDetailsView } from './place-details';
import { googleMapsUrl, navigationStatus, osmUrl, walkMinutes } from './status';

const RADIUS_STORAGE_KEY = 'rw.radius';
const FRESH_FIX_MS = 10_000;
const SLOW_LOCATING_MS = 20_000;

type UiError = 'permission' | 'unsupported' | 'data';
type CompassPermission = 'unrequested' | 'pending' | 'granted' | 'denied';

function safeStorage(win: Window): Storage {
  try {
    const { localStorage } = win;
    localStorage.getItem(RADIUS_STORAGE_KEY);
    return localStorage;
  } catch {
    const memory = new Map<string, string>();
    return {
      get length() {
        return memory.size;
      },
      clear: () => {
        memory.clear();
      },
      getItem: (key) => memory.get(key) ?? null,
      key: (index) => [...memory.keys()][index] ?? null,
      removeItem: (key) => {
        memory.delete(key);
      },
      setItem: (key, value) => {
        memory.set(key, value);
      },
    };
  }
}

function savedRadius(storage: Storage): RadiusKm {
  const value = Number(storage.getItem(RADIUS_STORAGE_KEY));
  return isRadiusKm(value) ? value : DEFAULT_RADIUS_KM;
}

export async function startApp(root: HTMLElement, win: Window): Promise<void> {
  const storage = safeStorage(win);
  const i18n: I18n = createI18n({
    storage,
    preferredLanguages: win.navigator.languages,
    documentElement: win.document.documentElement,
  });
  const store: SessionStore = createSessionStore({ storage, now: Date.now });
  const tracker = createHeadingTracker({ now: Date.now });
  const arrival = createArrivalDetector();
  const wakeLock = createWakeLock(win.navigator);
  const signal = createArrivalSignal(win);
  const hasGeolocation = 'geolocation' in win.navigator;

  let dataset: PoiDataset | null = null;
  const datasetPromise = loadPoiDataset(win.fetch.bind(win)).then((loaded) => {
    dataset = loaded;
    return loaded;
  });
  datasetPromise.catch(() => {
    uiError = 'data';
    render();
  });

  let detailsPromise: Promise<ReadonlyMap<OsmId, PoiDetails> | null> | null = null;
  const loadDetails = () =>
    (detailsPromise ??= loadPoiDetails(win.fetch.bind(win)).catch(() => {
      detailsPromise = null;
      return null;
    }));

  const position: PositionSourceSelection = await createPositionSource(win.location.search);
  const simulator = position.kind === 'simulator' ? await import('../sensors/simulator') : null;
  const simulatedCompass = simulator ? new simulator.SimulatedCompassSource() : null;
  const analytics = createBrowserAnalytics(win, position.kind === 'simulator');
  let isModeTracked = false;
  let modeSince = Date.now();
  const compass: HeadingSource | null =
    simulatedCompass ?? (await createCompassSource(win.location.search, win));

  let compassPermission: CompassPermission =
    compass !== null && simulatedCompass === null && isOrientationPermissionRequired()
      ? 'unrequested'
      : 'granted';
  let radiusKm = savedRadius(storage);
  let uiError: UiError | null = null;
  let lastFix: PositionFix | null = null;
  let positionStarted = false;
  let compassStarted = false;
  let resolving = false;
  let navigationView: NavigationView | null = null;
  let rotation = 0;
  let slowTimer: ReturnType<typeof setTimeout> | null = null;

  const t = i18n.t;

  const isFresh = (fix: PositionFix | null): fix is PositionFix =>
    fix !== null && Date.now() - fix.timestamp <= FRESH_FIX_MS;

  function startCompass(): void {
    if (compass && !compassStarted && compassPermission === 'granted') {
      compassStarted = true;
      compass.start((heading) => {
        tracker.updateCompass(heading);
      });
    }
  }

  function restartCompass(): void {
    compass?.stop();
    compassStarted = false;
    startCompass();
  }

  function requestCompass(): void {
    if (compassPermission !== 'unrequested') {
      startCompass();
      return;
    }
    compassPermission = 'pending';
    void requestOrientationPermission().then((result) => {
      compassPermission = result === 'denied' ? 'denied' : 'granted';
      restartCompass();
      updateNavigation();
    });
  }

  function startPosition(): void {
    if (positionStarted) {
      return;
    }
    positionStarted = true;
    position.source.start(onFix, onPositionError);
  }

  function restartPosition(): void {
    position.source.stop();
    positionStarted = false;
    startPosition();
  }

  function onPositionError(error: PositionError): void {
    if (error.kind === 'denied') {
      position.source.stop();
      positionStarted = false;
      uiError = 'permission';
      store.dispatch({ type: 'RESET' });
      render();
    } else if (!hasGeolocation && position.kind === 'browser') {
      uiError = 'unsupported';
      store.dispatch({ type: 'RESET' });
      render();
    }
  }

  function onFix(fix: PositionFix): void {
    lastFix = fix;
    tracker.updateFix(fix);
    const state = store.getState();
    if (state.state === 'locating') {
      void resolveTarget(fix);
    } else if (state.state === 'navigating') {
      const distanceM = distanceMeters(fix, state.target.poi);
      const result = arrival.update({ distanceM, accuracyM: fix.accuracyM });
      if (result.arrived) {
        store.dispatch({ type: 'ARRIVED' });
        analytics.track('arrive');
        signal.play();
        return;
      }
      updateNavigation();
    }
  }

  async function resolveTarget(fix: PositionFix): Promise<void> {
    if (resolving) {
      return;
    }
    resolving = true;
    try {
      const loaded = dataset ?? (await datasetPromise);
      const state = store.getState();
      if (state.state !== 'locating') {
        return;
      }
      if (!isInCoverage(fix, loaded)) {
        store.dispatch({ type: 'LOCATED_OUT_OF_ZONE' });
        analytics.track('out_of_zone');
        return;
      }
      const result = pickTarget({
        position: fix,
        radiusKm: state.radiusKm,
        dataset: loaded,
        offeredIds: state.offeredIds,
        prevBearing: state.prevBearing ?? undefined,
        random: Math.random,
      });
      if (result.kind !== 'picked') {
        store.dispatch({ type: 'NO_CANDIDATES' });
        analytics.track('no_candidates');
        return;
      }
      const isFirstTarget = state.offeredIds.length === 0;
      store.dispatch({
        type: 'TARGET_PICKED',
        target: { poi: result.poi, bearing: result.bearing },
      });
      if (isFirstTarget) {
        isModeTracked = false;
        modeSince = Date.now();
        if (isRadiusKm(state.radiusKm)) {
          analytics.track(startEvent(state.radiusKm));
        }
      }
    } catch {
      return;
    } finally {
      resolving = false;
    }
  }

  function handleStart(): void {
    requestCompass();
    signal.unlock();
    storage.setItem(RADIUS_STORAGE_KEY, String(radiusKm));
    uiError = null;
    store.dispatch({ type: 'START', radiusKm });
    startPosition();
    if (isFresh(lastFix)) {
      void resolveTarget(lastFix);
    }
  }

  function handleGiveUp(): void {
    store.dispatch({ type: 'GIVE_UP' });
    analytics.track('give_up');
  }

  function updateNavigation(): void {
    const state = store.getState();
    if (state.state !== 'navigating' || !navigationView) {
      return;
    }
    const lang = i18n.language;
    const heading = tracker.getState();
    if (!isModeTracked) {
      const modeEvent = directionModeEvent(heading.mode, Date.now() - modeSince);
      if (modeEvent) {
        isModeTracked = true;
        analytics.track(modeEvent);
      }
    }
    const status = navigationStatus(heading.mode, heading.trend);
    const fix = lastFix;
    const distanceM = fix ? distanceMeters(fix, state.target.poi) : null;
    const distanceText = distanceM === null ? '…' : formatDistance(distanceM, lang);
    let rotationDeg: number | null = null;
    if (fix && heading.headingDeg !== null) {
      rotation = nextRotation(
        rotation,
        arrowAngle(bearingDegrees(fix, state.target.poi), heading.headingDeg),
      );
      rotationDeg = rotation;
    }
    const isImprecise = fix !== null && fix.accuracyM > 80;
    const accuracyText = fix
      ? isImprecise
        ? t('navigation.imprecise')
        : t('navigation.accuracy', { meters: Math.round(fix.accuracyM) })
      : t('locating.title');
    navigationView.update({
      distanceText,
      distanceLabel: t('navigation.distanceLabel', { distance: distanceText }),
      rotationDeg,
      arrowLabel: t('navigation.arrowLabel'),
      statusText: `${t(status.modeKey)} · ${accuracyText}`,
      trendText: status.trendKey ? t(status.trendKey) : null,
      hintText: status.hintKey ? t(status.hintKey) : null,
      showEnableCompass: compassPermission === 'unrequested',
    });
  }

  function languageSwitch(): HTMLElement {
    return h(
      'div',
      { class: 'lang', role: 'group', 'aria-label': t('language.label') },
      ...(['ru', 'en'] as const).map((lang) =>
        button(
          t(`language.${lang}`),
          () => {
            i18n.setLanguage(lang);
          },
          'secondary',
          { 'aria-pressed': String(i18n.language === lang) },
        ),
      ),
    );
  }

  function screen(...children: (Node | string | null | false)[]): HTMLElement {
    return h('section', { class: 'screen' }, languageSwitch(), ...children);
  }

  function startScreen(): HTMLElement {
    const options = h(
      'div',
      { class: 'segments', role: 'group', 'aria-label': t('start.radiusLabel') },
      ...RADIUS_OPTIONS_KM.map((km) =>
        button(
          t('start.radiusOption', { km }),
          () => {
            radiusKm = km;
            render();
          },
          'secondary',
          { 'aria-pressed': String(km === radiusKm) },
        ),
      ),
    );
    return screen(
      h('h1', {}, t('app.title')),
      h('p', { class: 'lead' }, t('app.tagline')),
      h('p', {}, t('start.hint')),
      h('h2', {}, t('start.radiusLabel')),
      options,
      button(t('start.button'), handleStart, 'primary', { class: 'btn btn-primary btn-large' }),
      h(
        'details',
        { class: 'privacy' },
        h('summary', {}, t('privacy.title')),
        h('p', {}, t('privacy.body')),
      ),
    );
  }

  function locatingScreen(): HTMLElement {
    const slow = h('p', { class: 'hint', hidden: '' }, t('locating.slow'));
    const retry = button(t('common.retry'), restartPosition, 'secondary', { hidden: '' });
    slowTimer = setTimeout(() => {
      slow.hidden = false;
      retry.hidden = false;
    }, SLOW_LOCATING_MS);
    return screen(
      h('div', { class: 'spinner', 'aria-hidden': 'true' }),
      h('h2', {}, t('locating.title')),
      slow,
      retry,
      button(
        t('common.backToStart'),
        () => {
          store.dispatch({ type: 'RESET' });
        },
        'secondary',
      ),
    );
  }

  function backButton(key: 'common.backToStart' | 'noCandidates.action' | 'common.newWalk') {
    return button(t(key), () => {
      store.dispatch({ type: 'RESET' });
    });
  }

  function placeBlock(state: Extract<SessionState, { target: unknown }>): HTMLElement[] {
    const lang = i18n.language;
    const { poi } = state.target;
    const name = placeName(poi, lang);
    const detailsSlot = h('div', { class: 'place-details' });
    void loadDetails().then((details) => {
      const entry = details?.get(poi.id);
      if (entry && detailsSlot.isConnected) {
        detailsSlot.replaceChildren(...placeDetailsView(entry, name, i18n));
      }
    });
    return [
      h('p', { class: 'place-name' }, name),
      h('p', { class: 'place-type' }, placeTypeLabel(poi, lang)),
      detailsSlot,
    ];
  }

  function errorScreen(error: UiError): HTMLElement {
    if (error === 'data') {
      return screen(
        h('h2', {}, t('error.generic')),
        h('p', {}, t('error.dataLoad')),
        button(t('common.retry'), () => {
          win.location.reload();
        }),
      );
    }
    if (error === 'unsupported') {
      return screen(h('h2', {}, t('permission.title')), h('p', {}, t('permission.unsupported')));
    }
    return screen(
      h('h2', {}, t('permission.title')),
      h('p', {}, t('permission.body')),
      h('p', { class: 'hint' }, t('permission.ios')),
      h('p', { class: 'hint' }, t('permission.android')),
      button(t('common.retry'), handleStart),
    );
  }

  function screenFor(state: SessionState): HTMLElement {
    switch (state.state) {
      case 'idle':
        return startScreen();
      case 'locating':
        return locatingScreen();
      case 'outOfZone':
        return screen(
          h('h2', {}, t('outOfZone.title')),
          h('p', {}, t('outOfZone.body')),
          backButton('common.backToStart'),
        );
      case 'noCandidates':
        return screen(
          h('h2', {}, t('noCandidates.title')),
          h('p', {}, t('noCandidates.body')),
          backButton('noCandidates.action'),
        );
      case 'navigating': {
        navigationView = createNavigationView({
          reroll: t('navigation.reroll'),
          giveUp: t('navigation.giveUp'),
          enableCompass: t('navigation.enableCompass'),
          giveUpTitle: t('giveUp.title'),
          giveUpBody: t('giveUp.body'),
          giveUpConfirm: t('giveUp.confirm'),
          giveUpCancel: t('giveUp.cancel'),
          onReroll: () => {
            store.dispatch({ type: 'REROLL' });
            analytics.track('reroll');
          },
          onGiveUp: handleGiveUp,
          onEnableCompass: requestCompass,
        });
        return navigationView.element;
      }
      case 'arrived':
        return screen(
          h('h2', {}, t('arrived.title')),
          ...placeBlock(state),
          h(
            'p',
            {},
            t('arrived.walkTime', { minutes: walkMinutes(state.startedAt, state.finishedAt) }),
          ),
          backButton('common.newWalk'),
        );
      case 'gaveUp':
        return screen(
          h('h2', {}, t('revealed.title')),
          ...placeBlock(state),
          h(
            'div',
            { class: 'actions' },
            link(t('revealed.openOsm'), osmUrl(state.target.poi.id)),
            link(
              t('revealed.openGoogle'),
              googleMapsUrl(state.target.poi.lat, state.target.poi.lon),
            ),
          ),
          backButton('common.newWalk'),
        );
    }
  }

  function render(): void {
    if (slowTimer !== null) {
      clearTimeout(slowTimer);
      slowTimer = null;
    }
    navigationView = null;
    const state = store.getState();
    root.replaceChildren(uiError ? errorScreen(uiError) : screenFor(state));
    if (state.state === 'navigating') {
      updateNavigation();
    }
  }

  function onStateChange(state: SessionState): void {
    if (state.state === 'navigating') {
      tracker.setTarget(state.target.poi);
      arrival.reset();
      wakeLock.acquire();
      startPosition();
      startCompass();
    } else {
      wakeLock.release();
    }
    if (state.state === 'locating' && isFresh(lastFix)) {
      void resolveTarget(lastFix);
    }
    if (state.state !== 'locating' && state.state !== 'navigating') {
      position.source.stop();
      positionStarted = false;
    }
  }

  store.subscribe((state) => {
    onStateChange(state);
    render();
  });
  i18n.subscribe(render);
  tracker.subscribe(updateNavigation);
  win.document.addEventListener('visibilitychange', () => {
    if (win.document.visibilityState === 'visible') {
      wakeLock.reacquireIfWanted();
    }
  });

  if (simulator && simulatedCompass && position.kind === 'simulator') {
    simulator.attachSimulatorControls(
      { position: position.source, compass: simulatedCompass },
      {
        document: win.document,
        getTarget: () => {
          const state = store.getState();
          return state.state === 'navigating' ? state.target.poi : null;
        },
      },
    );
  }

  onStateChange(store.getState());
  render();
}
