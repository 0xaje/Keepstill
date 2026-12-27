import { type ObjectName } from '../core/picture/objects.ts';
import { aboutMm, resultSentence, type MarkedMoment } from '../core/session/rehearsal.ts';
import { bodySentence } from '../core/session/body.ts';
import { talkSpans } from '../core/session/timeline.ts';
import { type Pictures } from './pictures.ts';
import { type PartResult } from './rehearsal.ts';

export * from './PictureFrame.tsx';
export * from './Reveal.tsx';
export * from './Explore.tsx';
export * from './Compare.tsx';

/**
 * Talking is not shown (decision 23 Dec): on a silent live run Presage TALKING reported talking for most of
 * the scan, so showing it would tell people they talked when they did not. It is still recorded by the test
 * switch for study. Set to true only if it is proven reliable.
 */
export const SHOW_TALKING = false;
export const findTalk = (flags: readonly boolean[], ls: number) => (SHOW_TALKING ? talkSpans(flags, ls) : []);
export interface PartView {
  result: PartResult;
  picture: Float32Array;
  /** Moments in time order. */
  moments: MarkedMoment[];
  /** Indices into `moments`, largest effect first. */
  order: number[];
}

export interface Attempt {
  number: number;
  object: ObjectName;
  kind: 'head' | 'body';
  /** Head scans: seconds in each part. */
  partSeconds: number;
  /** Body scans: lines in each hold and seconds in each hold. */
  perHold: number;
  holdSeconds: number;
  scale: number;
  parts: PartView[];
  /** The no-camera demo: SIMULATED movement, not the person's. */
  demo?: boolean;
  limitReached?: boolean;
  pattern?: 'in' | 'out';
}

export async function analyse(
  pictures: Pictures,
  object: ObjectName,
  results: PartResult[],
  markFor: (r: PartResult) => MarkedMoment[],
): Promise<PartView[]> {
  const out: PartView[] = [];
  for (const result of results) {
    const picture = await pictures.build(object, result.poses);
    const moments = markFor(result);
    const effects = moments.length ? await pictures.rank(object, result.poses, moments) : [];
    const order = moments.map((_, i) => i).sort((a, b) => (effects[b] ?? 0) - (effects[a] ?? 0));
    out.push({ result, picture, moments, order });
  }
  return out;
}

/** "Movement, about 3 mm, tilt about 2°" or, when a small tilt caused it, "A small tilt, about 0.5°". */
export function movementWords(m: MarkedMoment): string {
  const tilt = m.tiltDeg >= 1 ? `about ${Math.round(m.tiltDeg)}°` : `about ${m.tiltDeg.toFixed(1)}°`;
  if (m.gradual) {
    if (m.sizeMm < 1 && m.tiltDeg >= 0.3) return `A slow tilt, ${tilt}`;
    return `Slow drift, ${aboutMm(Math.max(1, m.sizeMm))}${m.tiltDeg >= 1 ? `, tilt ${tilt}` : ''}`;
  }
  if (m.sizeMm < 1 && m.tiltDeg >= 0.3) return `A small tilt, ${tilt}`;
  return `Movement, ${aboutMm(m.sizeMm)}${m.tiltDeg >= 1 ? `, tilt ${tilt}` : ''}`;
}

export function sentenceFor(p: PartView, attempt?: Pick<Attempt, 'kind' | 'perHold' | 'holdSeconds'>): string {
  if (attempt?.kind === 'body') return bodySentence(p.moments.map((m) => m.startLine), attempt.perHold, attempt.holdSeconds, p.result.notSeenHolds ?? 0);
  return resultSentence(p.order.map((i) => p.moments[i]!), p.result);
}
