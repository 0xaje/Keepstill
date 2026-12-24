import { GRID } from '../picture/objects.ts';

export * from './holdMovement.ts';
export * from './bodyResults.ts';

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
