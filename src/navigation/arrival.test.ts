import { describe, expect, it } from 'vitest';
import { createArrivalDetector } from './arrival';

describe('createArrivalDetector', () => {
  it('needs two consecutive fixes inside the radius', () => {
    const detector = createArrivalDetector();

    expect(detector.update({ distanceM: 20, accuracyM: 10 }).arrived).toBe(false);
    expect(detector.update({ distanceM: 25, accuracyM: 10 }).arrived).toBe(true);
  });

  it('starts over when a fix falls outside the radius', () => {
    const detector = createArrivalDetector();

    detector.update({ distanceM: 20, accuracyM: 10 });
    detector.update({ distanceM: 60, accuracyM: 10 });

    expect(detector.update({ distanceM: 20, accuracyM: 10 }).arrived).toBe(false);
  });

  it('refuses to arrive with poor accuracy and reports it', () => {
    const detector = createArrivalDetector();

    detector.update({ distanceM: 20, accuracyM: 100 });

    expect(detector.update({ distanceM: 20, accuracyM: 100 })).toEqual({
      arrived: false,
      isImprecise: true,
    });
  });

  it('uses the accuracy as the radius when it is larger than 30 m', () => {
    const detector = createArrivalDetector();

    detector.update({ distanceM: 45, accuracyM: 50 });

    expect(detector.update({ distanceM: 45, accuracyM: 50 })).toEqual({
      arrived: true,
      isImprecise: false,
    });
  });

  it('forgets progress on reset', () => {
    const detector = createArrivalDetector();

    detector.update({ distanceM: 10, accuracyM: 10 });
    detector.reset();

    expect(detector.update({ distanceM: 10, accuracyM: 10 }).arrived).toBe(false);
  });
});
