import { percentile } from '../stats.ts';

export * from './partCues.ts';
export * from './headMoments.ts';
export * from './headResults.ts';

// ---------- rehearsal types (spec section 7) --------------------------------------------

export type HeadLength = 'taster' | 'short' | 'standard' | 'long';

export interface RehearsalPlan {
  length: HeadLength;
  label: string;
  parts: number;
  partSeconds: number;
  /** About how long the whole rehearsal takes, settling and pauses included, minutes. */
  aboutMinutes: number;
}

export const HEAD_PLANS: Record<HeadLength, RehearsalPlan> = {
  taster: { length: 'taster', label: 'Taster', parts: 1, partSeconds: 45, aboutMinutes: 2 },
  short: { length: 'short', label: 'Short head scan', parts: 3, partSeconds: 45, aboutMinutes: 4 },
  standard: { length: 'standard', label: 'Standard head scan', parts: 5, partSeconds: 60, aboutMinutes: 7 },
  long: { length: 'long', label: 'Long head scan', parts: 8, partSeconds: 75, aboutMinutes: 13 },
};

export const HEAD_LENGTHS: readonly HeadLength[] = ['taster', 'short', 'standard', 'long'];

/** Settling lasts 35 seconds of clear camera time (spec section 5). */
export const SETTLE_MS = 35_000;

/** Pause between pictures. Starting value. */
export const BETWEEN_MS = 15_000;

/** "The noise is about to start" comes this long before lines are collected. */
export const WARNING_MS = 3_000;

// ---------- sound for each part (spec section 12) ---------------------------------------

export type PartSound = 'knock' | 'buzz' | 'rattle';

/** Pictures 1 and 4 knock, 2 and 5 buzz, 3 rattles; longer rehearsals repeat the cycle. */
export function soundForPart(partIndex: number): PartSound {
  const cycle: PartSound[] = ['knock', 'buzz', 'rattle', 'knock', 'buzz'];
  return cycle[((partIndex % cycle.length) + cycle.length) % cycle.length]!;
}

// ---------- settling: what counts as still (spec section 10) ----------------------------

export interface StillLimits {
  shiftLimitMm: number;
  tiltLimitDeg: number;
  /** Camera jitter learned while settling, for the record. */
  jitterMm: number;
}

/** Floors so a very steady camera never makes a breath of air count as movement. Starting values. */
export const MIN_SHIFT_LIMIT_MM = 0.5;

export const MIN_TILT_LIMIT_DEG = 0.3;

/** Ceiling so a shaky settle never hides real movement. Starting value. */
export const MAX_SHIFT_LIMIT_MM = 2;

/**
 * Still limits from settling poses: three times the camera jitter (spec section 10).
 * Jitter is the 95th percentile of wobble around a 1 s moving average, the same measure as the
 * stage 0 jitter test, so slow drift while settling does not count as jitter.
 */
export function stillLimits(samples: readonly { t: number; dxMm: number; dyMm: number; tiltDeg: number }[]): StillLimits {
  if (samples.length < 10) return { shiftLimitMm: MIN_SHIFT_LIMIT_MM, tiltLimitDeg: MIN_TILT_LIMIT_DEG, jitterMm: Number.NaN };
  const shift: number[] = [];
  const tilt: number[] = [];
  let lo = 0;
  let hi = 0;
  const sum = { dx: 0, dy: 0, tilt: 0 };
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]!;
    while (hi < samples.length && samples[hi]!.t <= s.t + 500) {
      sum.dx += samples[hi]!.dxMm; sum.dy += samples[hi]!.dyMm; sum.tilt += samples[hi]!.tiltDeg; hi++;
    }
    while (samples[lo]!.t < s.t - 500) {
      sum.dx -= samples[lo]!.dxMm; sum.dy -= samples[lo]!.dyMm; sum.tilt -= samples[lo]!.tiltDeg; lo++;
    }
    const n = hi - lo;
    shift.push(Math.hypot(s.dxMm - sum.dx / n, s.dyMm - sum.dy / n));
    tilt.push(Math.abs(s.tiltDeg - sum.tilt / n));
  }
  const jitterMm = percentile(shift, 95);
  const jitterDeg = percentile(tilt, 95);
  return {
    shiftLimitMm: Math.min(MAX_SHIFT_LIMIT_MM, Math.max(MIN_SHIFT_LIMIT_MM, 3 * jitterMm)),
    tiltLimitDeg: Math.max(MIN_TILT_LIMIT_DEG, 3 * jitterDeg),
    jitterMm,
  };
}
