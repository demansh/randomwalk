import type { RadiusKm } from '../session';

export type DirectionModeEvent = 'compass' | 'gps' | 'hot-cold';

export type AnalyticsEvent =
  | `start:${RadiusKm}`
  | 'reroll'
  | 'arrive'
  | 'give_up'
  | 'out_of_zone'
  | 'no_candidates'
  | `mode:${DirectionModeEvent}`;

export const startEvent = (radiusKm: RadiusKm): AnalyticsEvent =>
  `start:${String(radiusKm)}` as AnalyticsEvent;

export interface Analytics {
  track(event: AnalyticsEvent): void;
}

export type GoatCounterCountVars = { path: string; title?: string; event?: boolean };

export type GoatCounterApi = { count: (vars: GoatCounterCountVars) => void };

export type ScriptLoader = (script: ScriptSpec) => Promise<void>;

export type ScriptSpec = {
  src: string;
  integrity: string;
  attributes: Readonly<Record<string, string>>;
};

export type PrivacySignals = {
  doNotTrack?: string | null | undefined;
  globalPrivacyControl?: boolean | undefined;
};

export const GOATCOUNTER_SCRIPT_URL = 'https://gc.zgo.at/count.v4.js';
export const GOATCOUNTER_SCRIPT_INTEGRITY =
  'sha384-nRw6qfbWyJha9LhsOtSb2YJDyZdKvvCFh0fJYlkquSFjUxp9FVNugbfy8q1jdxI+';

const SITE_CODE_PATTERN = /^[a-z0-9-]+$/;

export class NoopAnalytics implements Analytics {
  track(): void {
    return;
  }
}

export type GoatCounterOptions = {
  siteCode: string;
  pagePath: string;
  loadScript: ScriptLoader;
  getCounter: () => GoatCounterApi | undefined;
};

type LoadState = 'loading' | 'ready' | 'failed';

export class GoatCounterAnalytics implements Analytics {
  private state: LoadState = 'loading';
  private readonly queue: GoatCounterCountVars[];
  private readonly getCounter: () => GoatCounterApi | undefined;

  constructor({ siteCode, pagePath, loadScript, getCounter }: GoatCounterOptions) {
    this.getCounter = getCounter;
    this.queue = [{ path: pagePath }];
    loadScript({
      src: GOATCOUNTER_SCRIPT_URL,
      integrity: GOATCOUNTER_SCRIPT_INTEGRITY,
      attributes: {
        'data-goatcounter': `https://${siteCode}.goatcounter.com/count`,
        'data-goatcounter-settings': JSON.stringify({ no_onload: true }),
      },
    }).then(
      () => {
        this.state = 'ready';
        this.flush();
      },
      () => {
        this.fail();
      },
    );
  }

  track(event: AnalyticsEvent): void {
    if (this.state === 'failed') {
      return;
    }
    this.queue.push({ path: event, title: event, event: true });
    if (this.state === 'ready') {
      this.flush();
    }
  }

  private flush(): void {
    const counter = this.getCounter();
    if (!counter) {
      this.fail();
      return;
    }
    for (const vars of this.queue.splice(0)) {
      try {
        counter.count(vars);
      } catch {
        this.fail();
        return;
      }
    }
  }

  private fail(): void {
    this.state = 'failed';
    this.queue.length = 0;
  }
}

export function isTrackingAllowed(signals: PrivacySignals): boolean {
  return signals.doNotTrack !== '1' && signals.globalPrivacyControl !== true;
}

export const isValidSiteCode = (code: string | undefined): code is string =>
  code !== undefined && SITE_CODE_PATTERN.test(code);

export type AnalyticsDependencies = {
  siteCode: string | undefined;
  isSimulator: boolean;
  privacy: PrivacySignals;
  pagePath: string;
  loadScript: ScriptLoader;
  getCounter: () => GoatCounterApi | undefined;
};

export function createAnalytics(dependencies: AnalyticsDependencies): Analytics {
  const { siteCode, isSimulator, privacy } = dependencies;
  if (!isValidSiteCode(siteCode) || isSimulator || !isTrackingAllowed(privacy)) {
    return new NoopAnalytics();
  }
  return new GoatCounterAnalytics({ ...dependencies, siteCode });
}
