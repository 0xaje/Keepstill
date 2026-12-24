import { describe, expect, it } from 'vitest';
import { STILL_POSE, type Pose } from '../../src/core/picture/engine.ts';
import { GRID } from '../../src/core/picture/objects.ts';
import { movedOften, MOVED_OFTEN_WORDS, markMoments } from '../../src/core/session/rehearsal.ts';
import { still } from './fixtures.ts';

describe('moments from a live run (stage 5 hand check, 22 Dec)', () => {
  const lim = { shiftLimitMm: 1.46, tiltLimitDeg: 0.8 };
  const at = (n: number, f: (i: number) => Partial<Pose>): Pose[] =>
    Array.from({ length: n }, (_, i) => ({ ...STILL_POSE, ...f(i) }));
  it('a head still moving is not settled: the whole swing is one moment, sized from where you were', () => {
    // Shaped like lines 17 to 23 of the live run: 0.1, 1.3, 2.2, 2.0, 1.4, 0.6, 0.3 mm.
    const swing = [0.1, 1.3, 2.2, 2.0, 1.4, 0.6, 0.3];
    const poses = at(GRID, (i) => ({ dxMm: i >= 17 && i < 24 ? swing[i - 17]! : 0 }));
    const m = markMoments({ poses, lineSeconds: 0.176, waitingMs: 0, scanningMs: 45_000 }, lim);
    expect(m).toHaveLength(1);
    expect(m[0]!.startLine).toBe(19);
    expect(m[0]!.endLine).toBe(20);
    expect(m[0]!.sizeMm).toBeCloseTo(2.2, 6);
    expect(m[0]!.gradual).toBe(false);
  });
  it('slow drift is one gradual moment sized from the settled place, never "less than 1 mm"', () => {
    // 0.1 mm a line, from line 100: no single line moves past the limit.
    const poses = at(GRID, (i) => ({ dxMm: i < 100 ? 0 : Math.min(3, (i - 100) * 0.1) }));
    const m = markMoments({ poses, lineSeconds: 0.176, waitingMs: 0, scanningMs: 45_000 }, lim);
    expect(m.length).toBeGreaterThan(0);
    for (const x of m) {
      expect(x.gradual).toBe(true);
      expect(x.sizeMm).toBeGreaterThan(lim.shiftLimitMm);
    }
  });
});

describe('movedOften (spec section 17, movement that cannot be controlled)', () => {
  const rec = (scanningMs: number) => ({ poses: still(), scanningMs });
  it('is false for a still picture or a few movements', () => {
    expect(movedOften([], rec(45_000))).toBe(false);
    expect(movedOften([{ startLine: 10, endLine: 12 }, { startLine: 100, endLine: 101 }], rec(45_000))).toBe(false);
  });
  it('is true when a quarter of the lines are inside movements', () => {
    expect(movedOften([{ startLine: 0, endLine: 63 }], rec(45_000))).toBe(true);
  });
  it('is true at ten or more movements a minute', () => {
    const ms = Array.from({ length: 8 }, (_, i) => ({ startLine: i * 30, endLine: i * 30 }));
    expect(movedOften(ms, rec(45_000))).toBe(true);
    expect(movedOften(ms, rec(60_000))).toBe(false);
  });
  it('head scans: tiny moments do not count towards the offer (live run 23 Dec)', () => {
    const tiny = Array.from({ length: 8 }, (_, i) => ({ startLine: i * 30, endLine: i * 30, sizeMm: 0.9, tiltDeg: 0.6 }));
    expect(movedOften(tiny, rec(45_000))).toBe(true);
    expect(movedOften(tiny, rec(45_000), { headSizes: true })).toBe(false);
    const clear = tiny.map((m) => ({ ...m, sizeMm: 2.2 }));
    expect(movedOften(clear, rec(45_000), { headSizes: true })).toBe(true);
    const tilts = tiny.map((m) => ({ ...m, tiltDeg: 1.2 }));
    expect(movedOften(tilts, rec(45_000), { headSizes: true })).toBe(true);
  });
  it('never blames', () => {
    expect(MOVED_OFTEN_WORDS).toMatch(/not your fault/);
    expect(MOVED_OFTEN_WORDS).not.toMatch(/should|failed|too much|bad/i);
  });
});
