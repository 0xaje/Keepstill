// Body rehearsal: breath-hold commands, timing and the chest movement for each hold's lines
// (spec section 7, and the decision of 22 Dec 2026: no yes-or-no breath-hold verdict, the real
// chest movement moves the picture). Pure logic: no Electron, React or Presage imports.

import { STILL_POSE, type Pose } from '../picture/engine.ts';
import { GRID } from '../picture/objects.ts';
import { DEFAULT_CHEST_MOTION, type ChestMotionOptions } from '../breathing/motion.ts';
import { numberWord, type MarkedMoment, type PartRecord } from './rehearsal.ts';

export type BodyLength = 'short' | 'standard';
export type HoldPattern = 'out' | 'in';
export type HoldSeconds = 5 | 8 | 10;

export interface BodyPlan {
  length: BodyLength;
  label: string;
  parts: number;
  holdsPerPart: number;
  /** The spec's hold length for this rehearsal; the person may choose another allowed length. */
  holdSeconds: HoldSeconds;
  aboutMinutes: number;
}

export const BODY_PLANS: Record<BodyLength, BodyPlan> = {
  short: { length: 'short', label: 'Short body scan', parts: 1, holdsPerPart: 4, holdSeconds: 8, aboutMinutes: 3 },
  standard: { length: 'standard', label: 'Standard body scan', parts: 2, holdsPerPart: 4, holdSeconds: 10, aboutMinutes: 6 },
};
export const BODY_LENGTHS: readonly BodyLength[] = ['short', 'standard'];
/** 5, 8 or 10 seconds. Never longer (spec section 7). */
export const HOLD_CHOICES: readonly HoldSeconds[] = [5, 8, 10];
/** At least 20 seconds of normal breathing between holds. */
export const REST_MS = 20_000;
/** Never more than eight holds in a session. */
export const MAX_HOLDS = 8;
/**
 * After "hold", allow 2.5 s for the chest to stop before lines are collected. The spec said 1.5 s; the
 * user's live run on 22 Dec showed the chest still settling 1.5 to 3 s after "Now hold", which marked
 * still holds as movement. Changed with the user's approval (DECISIONS, 22 Dec).
 */
export const SETTLE_INTO_HOLD_MS = 2500;
/**
 * Stop reading this long before the hold ends. In the same run the breath after the hold showed in the
 * trace up to 0.4 s before the delayed end of the hold.
 */
export const END_TRIM_MS = 500;
/** Presage's chest trace shows movement about 1 s after it happens (measured in stage 0). */
export const TRACE_DELAY_MS = 1000;
/** A hold is seen only if the chest trace has no gap longer than this. */
export const MAX_TRACE_GAP_MS = 400;

export function linesPerHold(plan: Pick<BodyPlan, 'holdsPerPart'>): number {
  return Math.floor(GRID / plan.holdsPerPart);
}

// ---------- spoken commands (spec section 13) -------------------------------------------

export interface Command { words: string; ms: number }

/** The words before each hold, with how long each step lasts. The last step is "Now hold." */
export function holdCommands(pattern: HoldPattern): Command[] {
  return pattern === 'out'
    ? [{ words: 'Breathe in.', ms: 3000 }, { words: 'Breathe out.', ms: 3500 }, { words: 'Now hold.', ms: 0 }]
    : [{ words: 'Breathe in.', ms: 3500 }, { words: 'Now hold.', ms: 0 }];
}

export const RELEASE_WORDS = 'Breathe normally.';

// ---------- chest movement during one hold ----------------------------------------------

export interface ChestSample { t: number; v: number }

export interface HoldMovement {
  /** One pose per line of this hold. */
  poses: Pose[];
  /** False when the camera could not follow the chest for the whole hold. */
  seen: boolean;
}

/**
 * Chest movement for the lines of one hold.
 *
 * The trace is read from `fromT` to `toT` (trace time, already shifted for its 1 s delay). Presage's
 * filtered trace slides slowly toward zero during a hold, which is not movement, so a straight
 * line is fitted and taken away (the same detrending as the approved hold rule). What is left is
 * scaled by the person's own normal breath: one normal breath moves the picture `breathMm`.
 */
export function holdMovement(
  samples: readonly ChestSample[],
  fromT: number,
  toT: number,
  lines: number,
  normalHeight: number,
  options: ChestMotionOptions = DEFAULT_CHEST_MOTION,
): HoldMovement {
  if (!(normalHeight > 0)) throw new RangeError('holdMovement: normal breath height must be positive');
  if (!(toT > fromT) || lines < 1) throw new RangeError('holdMovement: empty hold');
  const s = samples.filter((x) => x.t >= fromT && x.t <= toT && Number.isFinite(x.v));
  const still = Array.from({ length: lines }, () => ({ ...STILL_POSE }));
  if (s.length < 3) return { poses: still, seen: false };
  let seen = s[0]!.t - fromT <= MAX_TRACE_GAP_MS && toT - s.at(-1)!.t <= MAX_TRACE_GAP_MS;
  for (let i = 1; i < s.length; i++) if (s[i]!.t - s[i - 1]!.t > MAX_TRACE_GAP_MS) seen = false;

  // Straight-line fit by least squares.
  const n = s.length;
  let st = 0, sv = 0;
  for (const x of s) { st += x.t; sv += x.v; }
  const mt = st / n, mv = sv / n;
  let num = 0, den = 0;
  for (const x of s) { num += (x.t - mt) * (x.v - mv); den += (x.t - mt) ** 2; }
  const slope = den > 0 ? num / den : 0;
  const residual = (x: ChestSample) => (x.v - (mv + slope * (x.t - mt))) / normalHeight;

  const span = (toT - fromT) / lines;
  const poses: Pose[] = [];
  let j = 0;
  for (let line = 0; line < lines; line++) {
    const a = fromT + line * span;
    const b = a + span;
    let sum = 0, count = 0;
    while (j < n && s[j]!.t < a) j++;
    for (let k = j; k < n && s[k]!.t < b; k++) { sum += residual(s[k]!); count++; }
    let c: number;
    if (count > 0) c = sum / count;
    else {
      // No sample inside this line: use the nearest one.
      const mid = (a + b) / 2;
      let best = s[0]!;
      for (const x of s) if (Math.abs(x.t - mid) < Math.abs(best.t - mid)) best = x;
      c = residual(best);
    }
    poses.push({ dxMm: 0, dyMm: c * options.breathMm, tiltDeg: 0, stretch: c * options.breathStretch });
  }
  return { poses, seen };
}

// ---------- results ---------------------------------------------------------------------

/**
 * Share of a normal breath that is marked as movement in a body picture. The spec said 30%; still holds
 * in the user's live run reached up to 28% with the corrected window, so 45% (the breath share of the
 * approved hold rule) is used. Real breaths in the same run read 105% to 281%. User approval 22 Dec.
 * The picture itself still moves by every amount; only the list of marked moments uses this.
 */
export const BODY_MARK_FRACTION = 0.45;

export const BODY_LIMITS = {
  shiftLimitMm: BODY_MARK_FRACTION * DEFAULT_CHEST_MOTION.breathMm,
  tiltLimitDeg: 90,
  stretchLimit: BODY_MARK_FRACTION * DEFAULT_CHEST_MOTION.breathStretch,
};

/**
 * Marked chest movement for a body picture (spec section 14: above the limit for 150 ms or more).
 * Each line's movement is already measured from its hold's own straight-line baseline, so a line
 * counts when it is above the limit itself. A smooth breath crosses the limit gradually, which the
 * head rule (steps between settled positions) reads as single-line steps, so it is not used here.
 * At most one moment per hold: lines above the limit in one hold are joined (live run, 22 Dec: one
 * breath was listed as "2, 4, 6 and 8 seconds in").
 */
export function markBodyMoments(record: PartRecord, perHold: number, limits = BODY_LIMITS): MarkedMoment[] {
  const p = record.poses;
  const above = (i: number) => Math.abs(p[i]!.dyMm) > limits.shiftLimitMm || Math.abs(p[i]!.stretch) > limits.stretchLimit;
  const out: MarkedMoment[] = [];
  for (let h = 0; h * perHold < p.length; h++) {
    const from = h * perHold;
    const to = Math.min(p.length, from + perHold) - 1;
    let first = -1, last = -1, lines = 0, size = 0;
    for (let i = from; i <= to; i++) {
      if (!above(i)) continue;
      if (first < 0) first = i;
      last = i;
      lines++;
      size = Math.max(size, Math.abs(p[i]!.dyMm));
    }
    if (first < 0 || lines * record.lineSeconds < 0.15 - 1e-9) continue;
    out.push({
      startLine: first, endLine: last, lasting: false, slip: { ...STILL_POSE },
      atSeconds: first * record.lineSeconds, sizeMm: size, tiltDeg: 0,
    });
  }
  return out;
}

/** Seconds of each hold that become lines. */
export function collectSeconds(holdSeconds: number): number {
  return holdSeconds - (SETTLE_INTO_HOLD_MS + END_TRIM_MS) / 1000;
}

/**
 * The part of the chest trace that belongs to one hold, in trace time. Presage's sample times follow
 * the laptop clock (stage 0), so wall times map straight across, shifted by the measured delay.
 */
export function holdWindow(nowHoldWall: number, holdEndWall: number): { fromT: number; toT: number } {
  return {
    fromT: nowHoldWall + SETTLE_INTO_HOLD_MS + TRACE_DELAY_MS,
    toT: holdEndWall + TRACE_DELAY_MS - END_TRIM_MS,
  };
}

/** Which hold a line belongs to, and about how many seconds into that hold. */
export function holdOfLine(line: number, perHold: number, holdSeconds: number): { hold: number; seconds: number } {
  const hold = Math.floor(line / perHold);
  const seconds = SETTLE_INTO_HOLD_MS / 1000 + ((line % perHold) / perHold) * collectSeconds(holdSeconds);
  return { hold, seconds };
}

/** "Chest moved in hold 2, about 6 seconds in" (spec section 20: describe, never "failed"). */
export function bodyMomentWords(startLine: number, perHold: number, holdSeconds: number): string {
  const { hold, seconds } = holdOfLine(startLine, perHold, holdSeconds);
  return `Chest moved in hold ${hold + 1}, about ${Math.round(seconds)} seconds in`;
}

/** One sentence under a body picture. */
export function bodySentence(momentStartLines: readonly number[], perHold: number, holdSeconds: number, notSeenHolds: number): string {
  if (notSeenHolds > 0) {
    return `I couldn't follow your chest for ${notSeenHolds === 1 ? 'one hold' : `${numberWord(notSeenHolds)} holds`}, so this picture can't be compared fairly.`;
  }
  if (momentStartLines.length === 0) return 'Your chest stayed still during every hold in this picture.';
  const holds = new Set(momentStartLines.map((l) => holdOfLine(l, perHold, holdSeconds).hold));
  const which = [...holds].sort((a, b) => a - b).map((h) => h + 1);
  const list = which.length === 1 ? `hold ${which[0]}` : `holds ${which.slice(0, -1).join(', ')} and ${which.at(-1)}`;
  return `Your chest moved during ${list}, and that changed this picture.`;
}

