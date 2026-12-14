import {
  createAnalytics,
  type Analytics,
  type GoatCounterApi,
  type PrivacySignals,
  type ScriptLoader,
} from './analytics';

type GoatCounterWindow = Window & { goatcounter?: GoatCounterApi };
type PrivacyNavigator = Navigator & { globalPrivacyControl?: boolean };

export function browserScriptLoader(document: Document): ScriptLoader {
  return ({ src, integrity, attributes }) =>
    new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.async = true;
      script.src = src;
      script.integrity = integrity;
      script.crossOrigin = 'anonymous';
      for (const [name, value] of Object.entries(attributes)) {
        script.setAttribute(name, value);
      }
      script.addEventListener('load', () => {
        resolve();
      });
      script.addEventListener('error', () => {
        reject(new Error(`failed to load ${src}`));
      });
      document.head.append(script);
    });
}

export function browserPrivacySignals(win: Window): PrivacySignals {
  const navigator = win.navigator as PrivacyNavigator;
  return {
    doNotTrack: navigator.doNotTrack,
    globalPrivacyControl: navigator.globalPrivacyControl,
  };
}

export function createBrowserAnalytics(win: Window, isSimulator: boolean): Analytics {
  const siteCode: unknown = import.meta.env.VITE_GOATCOUNTER_CODE;
  return createAnalytics({
    siteCode: typeof siteCode === 'string' ? siteCode : undefined,
    isSimulator,
    privacy: browserPrivacySignals(win),
    pagePath: win.location.pathname,
    loadScript: browserScriptLoader(win.document),
    getCounter: () => (win as GoatCounterWindow).goatcounter,
  });
}
