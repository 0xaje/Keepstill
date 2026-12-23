// SIMULATED data for tests only. Nothing here comes from a camera or a person.

import type { Point } from '../../src/core/movement/pose.ts';
import { compact, type Line, type MetaLine } from '../../stage0/recording.ts';

/** Deterministic pseudo-random numbers (mulberry32). */
export function seeded(seed = 1): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A SIMULATED 478-point face in pixels, with iris edges set to `irisPx` apart. */
export function simulatedFace(o: { irisPx?: number; seed?: number } = {}): Point[] {
  const rnd = seeded(o.seed ?? 7);
  const pts: Point[] = [];
  for (let i = 0; i < 478; i++) pts.push({ x: 540 + rnd() * 200, y: 260 + rnd() * 240 });
  const iris = o.irisPx ?? 20;
  pts[469] = { x: 600, y: 330 }; pts[471] = { x: 600 + iris, y: 330 };
  pts[474] = { x: 680, y: 330 }; pts[476] = { x: 680 + iris, y: 330 };
  return pts;
}

export function transformFace(
  pts: readonly Point[],
  t: { dx?: number; dy?: number; rotationDeg?: number; scale?: number },
): Point[] {
  const n = pts.length;
  const cx = pts.reduce((s, p) => s + p.x, 0) / n;
  const cy = pts.reduce((s, p) => s + p.y, 0) / n;
  const th = ((t.rotationDeg ?? 0) * Math.PI) / 180;
  const s = t.scale ?? 1;
  return pts.map((p) => {
    const x = p.x - cx, y = p.y - cy;
    return {
      x: cx + s * (x * Math.cos(th) - y * Math.sin(th)) + (t.dx ?? 0),
      y: cy + s * (x * Math.sin(th) + y * Math.cos(th)) + (t.dy ?? 0),
    };
  });
}

export const SIMULATED_META = (test: MetaLine['test'], requested = ['FACE_LANDMARKS', 'CHEST_BREATHING']): MetaLine => ({
  k: 'meta', sdkVersion: '3.5.0', test, requestedMetrics: requested, telemetry: false,
  startedAtUs: 1_700_000_000_000_000, args: {}, simulated: true,
});

/** Breathing that is SIMULATED: a sine wave, flat while `held(t)` is true. Times in ms. */
export function simulatedChest(
  fromMs: number, toMs: number, opts: { periodMs?: number; amp?: number; held?: (t: number) => boolean; hz?: number } = {},
): { t: number; v: number }[] {
  const out: { t: number; v: number }[] = [];
  const step = 1000 / (opts.hz ?? 30);
  let phase = 0;
  let prev = fromMs;
  for (let t = fromMs; t <= toMs; t += step) {
    if (!opts.held?.(t)) phase += ((t - prev) / (opts.periodMs ?? 4000)) * 2 * Math.PI;
    prev = t;
    out.push({ t, v: (opts.amp ?? 1) * Math.sin(phase) });
  }
  return out;
}

/** Build a SIMULATED recording text from lines, times given in ms and written as µs. */
export function toJsonl(lines: Line[]): string {
  return lines.map((l) => JSON.stringify(l)).join('\n') + '\n';
}

export function lmLine(tMs: number, pts: readonly Point[], extra: { stable?: boolean; reset?: boolean } = {}): Line {
  return {
    k: 'lm', t: Math.round(tMs * 1000), stable: extra.stable ?? true, reset: extra.reset ?? false,
    xy: pts.flatMap((p) => [compact(p.x), compact(p.y)]),
  };
}
