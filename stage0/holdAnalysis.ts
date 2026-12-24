import { evaluateHold, normalBreathHeight, type HoldResult } from '../src/core/breathing/breaths.ts';
import { type Recording } from './recording.ts';
import { cueWindows, type TraceName, chestTrace, codeAt } from './analysis.ts';

// ---------- holds and early breaths -------------------------------------------

export interface HoldTrial {
  trial: number;
  result: HoldResult | { result: 'not_seen'; reason: 'camera' | 'no_breath_height' };
  breatheNowAtS?: number;
  /** For early-breath trials: was the breath marked near the "breathe now" cue? */
  markedNearCue?: boolean;
}

export interface HoldsResult {
  normalHeight: number | null;
  settleBreaths: number;
  trials: HoldTrial[];
}

/** Non-ok camera statuses (other than movement) covering more than 20% of the hold make it "not seen". */
function cameraUnclear(rec: Recording, start: number, end: number): boolean {
  let bad = 0, n = 0;
  for (let t = start; t <= end; t += 100) {
    const c = codeAt(rec, t);
    n++;
    if (c !== null && c !== 0 && c !== 12) bad++;
  }
  return n > 0 && bad / n > 0.2;
}

export function analyseHolds(rec: Recording, which: TraceName = 'chest'): HoldsResult {
  const trace = chestTrace(rec, which);
  const settle = cueWindows(rec, 'settle')[0];
  const nb = settle ? normalBreathHeight(trace.filter((s) => s.t >= settle.start && s.t <= settle.end)) : null;
  const trials: HoldTrial[] = cueWindows(rec, 'hold').map((w) => {
    const trial = w.cue.trial ?? 0;
    const holdMs = (w.cue.holdS ?? 0) * 1000;
    const end = w.start + holdMs;
    const at = w.cue.breatheNowAtS;
    if (!nb) return { trial, result: { result: 'not_seen', reason: 'no_breath_height' }, breatheNowAtS: at };
    if (cameraUnclear(rec, w.start, end)) return { trial, result: { result: 'not_seen', reason: 'camera' }, breatheNowAtS: at };
    const result = evaluateHold(trace, nb.height, w.start, end);
    const out: HoldTrial = { trial, result, breatheNowAtS: at };
    if (at !== undefined) {
      out.markedNearCue = result.result === 'breath'
        && result.breathAtMs >= at * 1000 - 500 && result.breathAtMs <= at * 1000 + 3000;
    }
    return out;
  });
  return { normalHeight: nb?.height ?? null, settleBreaths: nb?.breaths ?? 0, trials };
}

/**
 * Safety check for the hold rule: pretend holds while the person was breathing normally (settling time and the
 * rests after each release). Any "kept" here is a false keep. The goal is none.
 */
export function falseKeeps(rec: Recording, holdMs: number, which: TraceName = 'chest'): { tried: number; kept: number } | null {
  const trace = chestTrace(rec, which);
  const settle = cueWindows(rec, 'settle')[0];
  if (!settle) return null;
  const nb = normalBreathHeight(trace.filter((s) => s.t >= settle.start && s.t <= settle.end));
  if (!nb) return null;
  let tried = 0, kept = 0;
  for (const w of [settle, ...cueWindows(rec, 'release')]) {
    for (let s = w.start + 2000; s + holdMs + 2000 <= w.end; s += 1000) {
      tried++;
      if (evaluateHold(trace, nb.height, s, s + holdMs).result === 'kept') kept++;
    }
  }
  return { tried, kept };
}
