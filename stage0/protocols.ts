import { type TestName } from './recording.ts';

export * from './buildProtocol.ts';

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
