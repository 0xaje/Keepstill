import { STILL_POSE } from '../picture/engine.ts';
import { DEFAULT_CHEST_MOTION } from '../breathing/motion.ts';
import { numberWord, type MarkedMoment, type PartRecord } from './rehearsal.ts';
import { SETTLE_INTO_HOLD_MS, END_TRIM_MS, TRACE_DELAY_MS } from './body.ts';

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
  if (momentStartLines.length === 0) return 'No chest movement reached the marking threshold during these holds.';
  const holds = new Set(momentStartLines.map((l) => holdOfLine(l, perHold, holdSeconds).hold));
  const which = [...holds].sort((a, b) => a - b).map((h) => h + 1);
  const list = which.length === 1 ? `hold ${which[0]}` : `holds ${which.slice(0, -1).join(', ')} and ${which.at(-1)}`;
  return `Your chest moved during ${list}, and that changed this picture.`;
}
