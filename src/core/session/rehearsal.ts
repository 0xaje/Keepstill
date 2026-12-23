// Head rehearsal plan, settling, voice cues and results (spec sections 7, 10, 13, 14).
// Pure logic: no Electron, React or Presage imports.

import type { Pose } from '../picture/engine.ts';
import { findMoments, type Moment } from '../picture/undo.ts';
import { percentile } from '../stats.ts';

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

// ---------- voice cues during a part (spec section 13) ----------------------------------

export type Cue = 'sound_warning' | 'keep_still' | 'halfway' | 'waiting' | 'seeing_again' | 'lost';

/** Decides when each spoken line is due. One instance per part. Never repeats a line without cause. */
export class PartCues {
  private warned = false;
  private started = false;
  private halfway = false;
  private waiting = false;
  private lost = false;

  /**
   * @param phase 'warning' before lines are collected, 'scanning' while they are.
   * @param progress share of lines collected, 0 to 1.
   * @param signal the signal state from StatusTracker.
   */
  update(phase: 'warning' | 'scanning', progress: number, signal: 'seeing' | 'gap' | 'waiting' | 'lost'): Cue[] {
    const out: Cue[] = [];
    if (!this.warned) { this.warned = true; out.push('sound_warning'); }
    if (phase === 'warning') return out;
    if (!this.started) { this.started = true; out.push('keep_still'); }
    const away = signal === 'waiting' || signal === 'lost';
    if (away && !this.waiting) { this.waiting = true; out.push('waiting'); }
    if (signal === 'lost' && !this.lost) { this.lost = true; out.push('lost'); }
    if (!away && this.waiting) { this.waiting = false; this.lost = false; out.push('seeing_again'); }
    if (!this.halfway && progress >= 0.5 && !away) { this.halfway = true; out.push('halfway'); }
    return out;
  }
}

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

export function numberWord(n: number): string {
  return NUMBER_WORDS[n] ?? String(n);
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The spoken and captioned words for each cue (spec section 13). Never "good job", "failed", "perfect" or "ready". */
export function cueWords(cue: Cue, partSeconds: number): string {
  switch (cue) {
    case 'sound_warning': return 'The noise is about to start.';
    case 'keep_still': return `Keep still. This part lasts ${secondsWords(partSeconds)}.`;
    case 'halfway': return 'Halfway.';
    case 'waiting': return "I can't see you, so the scan is waiting.";
    case 'seeing_again': return 'Seeing you again. The scan carries on.';
    case 'lost': return "I still can't see you. You can wait, or finish here.";
  }
}

/** 45 -> "forty-five seconds", 60 -> "one minute", 75 -> "seventy-five seconds". */
export function secondsWords(s: number): string {
  if (s === 60) return 'one minute';
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  if (s < 13) return `${numberWord(s)} seconds`;
  if (s < 20) return `${['thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'][s - 13]} seconds`;
  const t = tens[Math.floor(s / 10)]!;
  return `${s % 10 === 0 ? t : `${t}-${numberWord(s % 10)}`} seconds`;
}

// ---------- results (spec section 14) ---------------------------------------------------

export interface PartRecord {
  /** One pose per line, in order. Never the video. */
  poses: Pose[];
  /** Seconds each line took. */
  lineSeconds: number;
  /** Time the scan waited because the camera could not see, ms. */
  waitingMs: number;
  /** Time the scan was collecting lines, ms. */
  scanningMs: number;
}

export interface MarkedMoment extends Moment {
  /** When it began, seconds into the part. */
  atSeconds: number;
  /** Biggest estimated shift during or after it, mm. */
  sizeMm: number;
  /** Biggest tilt change, degrees. */
  tiltDeg: number;
  /** True when the head never moved past the limit within one second: a slow drift, not a sudden movement. */
  gradual?: boolean;
}

export function markMoments(
  record: PartRecord,
  limits: Pick<StillLimits, 'shiftLimitMm' | 'tiltLimitDeg'> & { stretchLimit?: number },
  /** Shortest moment kept, seconds. Spec: 150 ms. Body scans check this after joining a hold. */
  minSeconds = 0.15,
): MarkedMoment[] {
  const poses = record.poses;
  // Spec section 14: above the limit for 150 ms or more, grouped within 1 second, in real time.
  const ls = record.lineSeconds > 0 ? record.lineSeconds : 0.2;
  const moments = findMoments(poses, {
    mergeGapLines: Math.max(1, Math.round(1 / ls)),
    // Settled: half a second within half the limits.
    settleLines: Math.max(3, Math.round(0.5 / ls)),
    minLines: Math.max(1, Math.ceil(minSeconds / ls - 1e-9)),
    shiftLimitMm: limits.shiftLimitMm,
    tiltLimitDeg: limits.tiltLimitDeg,
    ...(limits.stretchLimit !== undefined ? { stretchLimit: limits.stretchLimit } : {}),
  });
  return moments.map((m) => {
    // Size is measured from where the person was settled, the same position the limit is checked against.
    const before = m.from ?? (m.startLine > 0 ? poses[m.startLine - 1]! : { dxMm: 0, dyMm: 0, tiltDeg: 0, stretch: 0 });
    let sizeMm = 0;
    let tiltDeg = 0;
    const last = Math.min(poses.length - 1, m.endLine + (m.lasting ? 1 : 0));
    for (let i = m.startLine; i <= last; i++) {
      const p = poses[i]!;
      sizeMm = Math.max(sizeMm, Math.hypot(p.dxMm - before.dxMm, p.dyMm - before.dyMm));
      tiltDeg = Math.max(tiltDeg, Math.abs(p.tiltDeg - before.tiltDeg));
    }
    // Slow drift: within any one second around the moment, the head never moved past the limit.
    const w = Math.max(1, Math.round(1 / ls));
    let step = false;
    for (let i = Math.max(0, m.startLine - w); i <= last && !step; i++) {
      for (let k = i + 1; k <= Math.min(poses.length - 1, i + w); k++) {
        const a = poses[i]!, b = poses[k]!;
        if (Math.hypot(b.dxMm - a.dxMm, b.dyMm - a.dyMm) > limits.shiftLimitMm || Math.abs(b.tiltDeg - a.tiltDeg) > limits.tiltLimitDeg) { step = true; break; }
      }
    }
    return { ...m, atSeconds: m.startLine * record.lineSeconds, sizeMm, tiltDeg, gradual: !step };
  });
}

/** "0:22" */
export function clockTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** True when more than a quarter of the session was waiting (spec section 14). */
/**
 * Movement that may be hard to control (spec section 17): a quarter or more of the picture's lines
 * inside movements, or ten or more movements a minute. This only decides whether to offer sound off
 * and a shorter rehearsal. It is never shown as a judgement and never plays a warning tone.
 */
/**
 * Head scans only: a moment counts towards the offer when it is clearly visible, about 2 mm or a 1-degree tilt.
 * A very still person whose limit is under 1 mm can collect many tiny moments; telling them movement is hard to
 * control would be wrong (live run, 23 Dec: 8 moments, all about 1 mm or less).
 */
export const OFFER_MIN_MM = 2;
export const OFFER_MIN_DEG = 1;

export function movedOften(
  allMoments: readonly (Pick<MarkedMoment, 'startLine' | 'endLine'> & Partial<Pick<MarkedMoment, 'sizeMm' | 'tiltDeg'>>)[],
  record: Pick<PartRecord, 'poses' | 'scanningMs'>,
  options: { headSizes?: boolean } = {},
): boolean {
  const moments = options.headSizes
    ? allMoments.filter((m) => (m.sizeMm ?? 0) >= OFFER_MIN_MM - 0.5 || (m.tiltDeg ?? 0) >= OFFER_MIN_DEG)
    : allMoments;
  if (moments.length === 0 || record.poses.length === 0) return false;
  const lines = moments.reduce((n, m) => n + (m.endLine - m.startLine + 1), 0);
  const minutes = record.scanningMs / 60_000;
  return lines / record.poses.length >= 0.25 || (minutes > 0 && moments.length / minutes >= 10);
}

/** Words for that offer. Plain, and never blaming. */
export const MOVED_OFTEN_WORDS =
  "Some movement is hard to control, and that's not your fault. If it helps, you could try with the sound off, or a shorter rehearsal.";

export function tooMuchWaiting(record: Pick<PartRecord, 'waitingMs' | 'scanningMs'>): boolean {
  const total = record.waitingMs + record.scanningMs;
  return total > 0 && record.waitingMs / total > 0.25;
}

/**
 * The one sentence under the picture (spec section 14).
 * @param ranked moments in order of effect, largest first.
 */
export function resultSentence(ranked: readonly MarkedMoment[], record: Pick<PartRecord, 'waitingMs' | 'scanningMs'>): string {
  if (tooMuchWaiting(record)) return "There wasn't enough clear camera time to compare fairly.";
  if (ranked.length === 0) return 'No movements changed this picture.';
  if (ranked.length === 1) return `One movement changed this picture, at ${clockTime(ranked[0]!.atSeconds)}.`;
  return `${capital(numberWord(ranked.length))} movements changed this picture. The one at ${clockTime(ranked[0]!.atSeconds)} changed it most.`;
}

/** "about 3 mm" (spec: say "about" for every distance). */
export function aboutMm(mm: number): string {
  if (mm < 1) return 'less than 1 mm';
  return `about ${Math.round(mm)} mm`;
}

/** "Paused for 6 seconds", or null when the scan never waited a whole second. */
export function waitingWords(waitingMs: number): string | null {
  const s = Math.round(waitingMs / 1000);
  if (s < 1) return null;
  return `Paused for ${s} second${s === 1 ? '' : 's'}`;
}

/** What differed between two attempts, without claiming practice caused it (spec section 14). */
export function compareWords(a: number, b: number): string {
  const w = (n: number) => (n === 1 ? 'one movement' : `${numberWord(n)} movements`);
  if (a === b) return `Both pictures had ${w(a)}.`;
  return `${capital(w(b))} this time, ${w(a)} before.`;
}
