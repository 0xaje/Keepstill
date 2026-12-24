import { numberWord, capital } from './partCues.ts';
import { type PartRecord, type MarkedMoment } from './headMoments.ts';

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
