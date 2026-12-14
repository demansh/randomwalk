export {
  BrowserPositionSource,
  createPositionSource,
  mapPositionError,
  parseSimParam,
  toFix,
  WATCH_OPTIONS,
  type FixListener,
  type GeolocationApi,
  type PositionError,
  type PositionErrorKind,
  type PositionErrorListener,
  type PositionFix,
  type PositionSource,
  type PositionSourceSelection,
} from './position';
export type { SimDirection, SimulatedPositionSource, SimulatorOptions } from './simulator';
export {
  BrowserCompassSource,
  createCompassSource,
  createHeadingTracker,
  headingFromReading,
  isOrientationPermissionRequired,
  requestOrientationPermission,
  type HeadingSource,
  type HeadingState,
  type HeadingTracker,
  type OrientationPermission,
} from './heading';
export {
  compassHeadingFromEuler,
  courseFromFixes,
  distanceTrend,
  selectMode,
  smoothHeading,
  type HeadingMode,
  type Trend,
} from './heading-math';
export type { SimulatedCompassSource } from './simulator-compass';
