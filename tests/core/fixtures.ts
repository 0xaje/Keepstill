import { STILL_POSE, type Pose } from '../../src/core/picture/engine.ts';
import { GRID } from '../../src/core/picture/objects.ts';

export const trace = (from: number, to: number, f: (t: number) => number, step = 33) => {
  const out = [];
  for (let t = from; t <= to; t += step) out.push({ t, v: f(t) });
  return out;
};


export const maxAbsDiff = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]! - b[i]!));
  return m;
};


export const still = (): Pose[] => Array.from({ length: GRID }, () => ({ ...STILL_POSE }));
