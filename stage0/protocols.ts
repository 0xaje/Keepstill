// Timed instructions for each stage 0 test (spec section 22).
// Pure: the caller supplies the random number source, so tests are repeatable.

import type { TestName } from './recording.ts';

export interface Step {
  /** Cue name written to the recording. */
  name: string;
  /** Words shown and, if voice is on, spoken. */
  say: string;
  durationMs: number;
  trial?: number;
  stepMm?: number;
  holdS?: number;
  breatheNowAtS?: number;
}

export interface ProtocolOptions {
  seconds: number;
  stepMm: number;
  trials: number;
  count: number;
  holdS: number;
  pattern: 'out' | 'in';
}

/** Product limits from spec section 7. The tests never go past them. */
export const MAX_HOLDS_PER_SESSION = 8;
export const ALLOWED_HOLD_SECONDS = [5, 8, 10] as const;
export const MIN_REST_MS = 20_000;
export const SETTLE_MS = 35_000;

export function validateOptions(test: TestName, o: ProtocolOptions): string | null {
  if (test === 'holds' || test === 'early') {
    if (!Number.isInteger(o.count) || o.count < 1 || o.count > MAX_HOLDS_PER_SESSION) {
      return `--count must be 1 to ${MAX_HOLDS_PER_SESSION}. Keepstill never asks for more than ${MAX_HOLDS_PER_SESSION} holds in one session.`;
    }
    if (test === 'holds' && !(ALLOWED_HOLD_SECONDS as readonly number[]).includes(o.holdS)) {
      return '--hold must be 5, 8 or 10 seconds. Never longer.';
    }
  }
  if (test === 'move') {
    if (!(o.stepMm > 0 && o.stepMm <= 20)) return '--step must be between 0 and 20 mm.';
    if (!Number.isInteger(o.trials) || o.trials < 1 || o.trials > 20) return '--trials must be 1 to 20.';
  }
  if ((test === 'free' || test === 'still') && !(o.seconds >= 10 && o.seconds <= 600)) {
    return '--seconds must be 10 to 600.';
  }
  return null;
}

function breathIn(pattern: 'out' | 'in'): Step[] {
  return pattern === 'out'
    ? [
        { name: 'prep_in', say: 'Breathe in.', durationMs: 3000 },
        { name: 'prep_out', say: 'Breathe out.', durationMs: 3000 },
      ]
    : [
        { name: 'prep_out', say: 'Breathe out.', durationMs: 3000 },
        { name: 'prep_in', say: 'Breathe in.', durationMs: 3000 },
      ];
}

export function buildProtocol(test: TestName, o: ProtocolOptions, random: () => number = Math.random): Step[] {
  const err = validateOptions(test, o);
  if (err) throw new RangeError(err);
  const ready: Step = { name: 'ready', say: 'Get comfortable and look at the camera. Starting soon.', durationMs: 5000 };
  switch (test) {
    case 'free':
      return [ready, { name: 'free', say: 'Sit normally and breathe normally.', durationMs: o.seconds * 1000 }];
    case 'still':
      return [ready, { name: 'still', say: 'Keep still.', durationMs: o.seconds * 1000 }];
    case 'move': {
      const steps: Step[] = [ready];
      for (let trial = 1; trial <= o.trials; trial++) {
        steps.push(
          { name: 'baseline', say: `Trial ${trial}. Hold still.`, durationMs: 4000, trial, stepMm: o.stepMm },
          { name: 'move', say: `Slide ${o.stepMm} millimetres to the side now.`, durationMs: 3000, trial, stepMm: o.stepMm },
          { name: 'after', say: 'Hold still.', durationMs: 4000, trial, stepMm: o.stepMm },
          { name: 'back', say: 'Slide back.', durationMs: 3000, trial, stepMm: o.stepMm },
        );
      }
      return steps;
    }
    case 'holds':
    case 'early': {
      const steps: Step[] = [ready, { name: 'settle', say: "Breathe normally. I'm learning how you breathe.", durationMs: SETTLE_MS }];
      for (let trial = 1; trial <= o.count; trial++) {
        steps.push(...breathIn(o.pattern).map((s) => ({ ...s, trial })));
        if (test === 'holds') {
          steps.push({ name: 'hold', say: 'Now hold.', durationMs: o.holdS * 1000, trial, holdS: o.holdS });
        } else {
          // Broken on purpose: a 10 second hold with "breathe now" between 3 and 7 seconds.
          const holdS = 10;
          const at = Math.round((3 + random() * 4) * 10) / 10;
          steps.push(
            { name: 'hold', say: 'Now hold.', durationMs: at * 1000, trial, holdS, breatheNowAtS: at },
            { name: 'breathe_now', say: 'Breathe now.', durationMs: (holdS - at) * 1000, trial, holdS, breatheNowAtS: at },
          );
        }
        steps.push({ name: 'release', say: 'Breathe normally.', durationMs: MIN_REST_MS, trial });
      }
      return steps;
    }
  }
}

export function protocolDurationMs(steps: readonly Step[]): number {
  return steps.reduce((s, x) => s + x.durationMs, 0);
}
