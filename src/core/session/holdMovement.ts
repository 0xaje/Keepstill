import { STILL_POSE, type Pose } from '../picture/engine.ts';
import { DEFAULT_CHEST_MOTION, type ChestMotionOptions } from '../breathing/motion.ts';
import { MAX_TRACE_GAP_MS } from './body.ts';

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
