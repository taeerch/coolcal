// Progress against daily targets (DSH-2, DSH-3, US-7a). Synthetic values.
import { describe, expect, it } from 'vitest';
import { hasTarget, targetProgress } from './progress';

const manual = { source: 'manual' } as const;

describe('progress against a target', () => {
  it('one number: left to it, reached, or over it', () => {
    const kcal = { ...manual, ideal: 1800 };
    expect(targetProgress(kcal, 1200)).toEqual({
      status: 'below',
      missing: 600,
      over: 0,
      toIdeal: 600,
      scale: 1800,
      low: 1800,
      high: 1800,
    });
    expect(targetProgress(kcal, 1800)?.status).toBe('inRange');
    expect(targetProgress(kcal, 1900)).toMatchObject({ status: 'above', over: 100, scale: 1900, toIdeal: -100 });
  });

  it('a range: below it, in it, above it (US-7a: 95 g is in range, 25 g below the ideal of 120)', () => {
    const protein = { ...manual, min: 90, max: 110 };
    expect(targetProgress(protein, 70)).toMatchObject({ status: 'below', missing: 20, over: 0, scale: 110 });
    expect(targetProgress(protein, 95)).toMatchObject({ status: 'inRange', missing: 0, over: 0 });
    expect(targetProgress(protein, 115)).toMatchObject({ status: 'above', over: 5 });
    expect(targetProgress(protein, 95)?.toIdeal).toBeUndefined();
    expect(targetProgress({ ...protein, ideal: 120 }, 95)).toMatchObject({
      status: 'inRange',
      toIdeal: 25,
      scale: 120,
    });
  });

  it('one bound only: "at least" is never over; "up to" is never missing', () => {
    expect(targetProgress({ ...manual, min: 25 }, 30)).toMatchObject({ status: 'inRange', over: 0 });
    expect(targetProgress({ ...manual, min: 25 }, 10)).toMatchObject({ status: 'below', missing: 15 });
    expect(targetProgress({ ...manual, max: 60 }, 0)).toMatchObject({ status: 'inRange', missing: 0, scale: 60 });
    expect(targetProgress({ ...manual, max: 60 }, 70)).toMatchObject({ status: 'above', over: 10 });
  });

  it('no number is no target', () => {
    expect(hasTarget(undefined)).toBe(false);
    expect(hasTarget(manual)).toBe(false);
    expect(targetProgress(manual, 10)).toBeUndefined();
    expect(targetProgress({ ...manual, max: 0 }, 0)).toMatchObject({ scale: 1 });
  });
});
