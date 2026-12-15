/**
 * Progress against a daily target (DSH-1, DSH-2, DSH-3, owner 2026-12-16): one number ("1,800 kcal"), a range
 * ("90–110 g protein"), both, or one bound. The range decides the status; an ideal alone is both its bottom
 * and its top. Nothing here rounds: the screen does.
 */
import type { NutrientTarget } from '../plan/plan';

export type TargetStatus = 'below' | 'inRange' | 'above';

export interface Progress {
  readonly status: TargetStatus;
  /** How much is missing to the bottom (the range's, or the ideal); 0 when there */
  readonly missing: number;
  /** How much is over the top (the range's, or the ideal); 0 when not over */
  readonly over: number;
  /** Ideal minus eaten, when there is an ideal: what is left to it (negative: past it) */
  readonly toIdeal?: number;
  /** The bar's full length: the largest of the target's numbers and what was eaten */
  readonly scale: number;
  /** The bottom and top as written, for the band on the bar */
  readonly low?: number;
  readonly high?: number;
}

/** True when a target has at least one number. */
export const hasTarget = (t: NutrientTarget | undefined): t is NutrientTarget =>
  t !== undefined && (t.ideal !== undefined || t.min !== undefined || t.max !== undefined);

/** Where `eaten` stands against a target; undefined when the target has no number. */
export function targetProgress(target: NutrientTarget | undefined, eaten: number): Progress | undefined {
  if (!hasTarget(target)) return undefined;
  const { ideal, min, max } = target;
  const low = min ?? ideal;
  const high = max ?? ideal;
  const status: TargetStatus =
    low !== undefined && eaten < low ? 'below' : high !== undefined && eaten > high ? 'above' : 'inRange';
  const scale = Math.max(eaten, high ?? 0, low ?? 0, ideal ?? 0, 1);
  return {
    status,
    missing: low !== undefined ? Math.max(0, low - eaten) : 0,
    over: high !== undefined ? Math.max(0, eaten - high) : 0,
    ...(ideal !== undefined && { toIdeal: ideal - eaten }),
    scale,
    ...(low !== undefined && { low }),
    ...(high !== undefined && { high }),
  };
}
