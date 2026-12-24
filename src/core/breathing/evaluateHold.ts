import { type TraceSample } from './breaths.ts';
import { type HoldOptions, DEFAULT_HOLD } from './holdOptions.ts';

export type HoldResult =
  | { result: 'kept'; heldMs: number }
  | { result: 'breath'; breathAtMs: number }
  | { result: 'not_seen'; reason: 'gap' | 'too_short' | 'unclear' | 'unsure' };

/**
 * Height of what is left in one window after removing its straight-line slide.
 * Presage's chest trace is filtered: a held breath slides smoothly back toward zero instead of staying flat.
 * A real breath bends the line, so it is left over after the straight line is taken out.
 */
export function wobble(samples: readonly TraceSample[], from: number, to: number): number {
  let n = 0, st = 0, sv = 0;
  for (let i = from; i <= to; i++) { n++; st += samples[i]!.t; sv += samples[i]!.v; }
  const mt = st / n, mv = sv / n;
  let num = 0, den = 0;
  for (let i = from; i <= to; i++) {
    const dt = samples[i]!.t - mt;
    num += dt * (samples[i]!.v - mv);
    den += dt * dt;
  }
  const k = den > 0 ? num / den : 0;
  let min = Infinity, max = -Infinity;
  for (let i = from; i <= to; i++) {
    const r = samples[i]!.v - mv - k * (samples[i]!.t - mt);
    if (r < min) min = r;
    if (r > max) max = r;
  }
  return max - min;
}

/**
 * Judge one hold between `startMs` (the "hold" command) and `endMs` (the release), in real time.
 * The trace is read `delayMs` later, because it arrives late. Every window from the end of the settling
 * time to the release must be still for "kept". Any window with a breath-sized wobble marks a breath.
 * Anything in between is "not seen" (unclear), never "kept". When Presage itself marks most of the judged trace
 * unreliable, the hold is "not seen" (unsure) and is not judged at all. A hold the camera could not judge is
 * "not seen", never "missed".
 */
export function evaluateHold(
  samples: readonly TraceSample[],
  normalHeight: number,
  startMs: number,
  endMs: number,
  options: HoldOptions = DEFAULT_HOLD,
): HoldResult {
  if (!(normalHeight > 0)) throw new RangeError('evaluateHold: normal height must be positive');
  const from = startMs + options.delayMs + options.settleMs;
  const to = endMs + options.delayMs;
  if (to - from <= options.windowMs) return { result: 'not_seen', reason: 'too_short' };
  const inside = samples.filter((s) => s.t >= from && s.t <= to);
  if (inside.length < 2) return { result: 'not_seen', reason: 'gap' };
  let prev = from;
  for (const s of inside) {
    if (s.t - prev > options.maxGapMs) return { result: 'not_seen', reason: 'gap' };
    prev = s.t;
  }
  if (to - prev > options.maxGapMs) return { result: 'not_seen', reason: 'gap' };
  const reliable = inside.filter((s) => s.stable !== false).length / inside.length;
  if (reliable < options.minReliable) return { result: 'not_seen', reason: 'unsure' };

  const holdLimit = options.holdFraction * normalHeight;
  const breathLimit = options.breathFraction * normalHeight;
  let allStill = true;
  let judged = 0;
  let lo = 0;
  for (let i = 0; i < inside.length; i++) {
    const t = inside[i]!.t;
    if (t - from < options.windowMs) continue;
    while (inside[lo]!.t < t - options.windowMs) lo++;
    const w = wobble(inside, lo, i);
    judged++;
    if (w > breathLimit) return { result: 'breath', breathAtMs: t - options.delayMs - startMs };
    if (w >= holdLimit) allStill = false;
  }
  // Never "kept" without at least one judged window.
  if (judged === 0) return { result: 'not_seen', reason: 'too_short' };
  if (allStill) return { result: 'kept', heldMs: to - from };
  return { result: 'not_seen', reason: 'unclear' };
}
