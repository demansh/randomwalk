import type { HeadingMode } from '../sensors';
import type { AnalyticsEvent } from './analytics';

export const HOT_COLD_SETTLE_MS = 20_000;

export function directionModeEvent(mode: HeadingMode, elapsedMs: number): AnalyticsEvent | null {
  switch (mode) {
    case 'compass':
      return 'mode:compass';
    case 'gps-course':
      return 'mode:gps';
    case 'hot-cold':
      return elapsedMs >= HOT_COLD_SETTLE_MS ? 'mode:hot-cold' : null;
  }
}
