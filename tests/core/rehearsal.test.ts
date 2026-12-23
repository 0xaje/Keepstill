import { describe, expect, it } from 'vitest';
import { STILL_POSE, type Pose } from '../../src/core/picture/engine.ts';
import { GRID } from '../../src/core/picture/objects.ts';
import {
  aboutMm, clockTime, compareWords, movedOften, MOVED_OFTEN_WORDS, cueWords, HEAD_PLANS, markMoments, PartCues, resultSentence,
  secondsWords, soundForPart, stillLimits, tooMuchWaiting, waitingWords, MIN_SHIFT_LIMIT_MM, MAX_SHIFT_LIMIT_MM,
  type PartRecord,
} from '../../src/core/session/rehearsal.ts';

const still = (): Pose[] => Array.from({ length: GRID }, () => ({ ...STILL_POSE }));

describe('rehearsal plans (spec section 7)', () => {
  it('match the table', () => {
    expect(HEAD_PLANS.taster).toMatchObject({ parts: 1, partSeconds: 45 });
    expect(HEAD_PLANS.short).toMatchObject({ parts: 3, partSeconds: 45 });
    expect(HEAD_PLANS.standard).toMatchObject({ parts: 5, partSeconds: 60 });
    expect(HEAD_PLANS.long).toMatchObject({ parts: 8, partSeconds: 75 });
  });
  it('sounds follow pictures 1-5 and repeat', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(soundForPart)).toEqual(['knock', 'buzz', 'rattle', 'knock', 'buzz', 'knock', 'buzz', 'rattle']);
  });
});

describe('stillLimits', () => {
  it('uses the floor for a very steady camera', () => {
    const s = Array.from({ length: 300 }, (_, i) => ({ t: i * 33, dxMm: 0.01 * Math.sin(i), dyMm: 0, tiltDeg: 0 }));
    expect(stillLimits(s).shiftLimitMm).toBe(MIN_SHIFT_LIMIT_MM);
  });
  it('is about three times the jitter for a noisy camera', () => {
    // Alternating +-0.3 mm: deviation from the 1 s average is 0.3 mm every frame.
    const s = Array.from({ length: 300 }, (_, i) => ({ t: i * 33, dxMm: i % 2 ? 0.3 : -0.3, dyMm: 0, tiltDeg: 0 }));
    const l = stillLimits(s);
    expect(l.jitterMm).toBeCloseTo(0.3, 1);
    expect(l.shiftLimitMm).toBeCloseTo(0.9, 1);
  });
  it('does not count slow drift as jitter', () => {
    const s = Array.from({ length: 1000 }, (_, i) => ({ t: i * 33, dxMm: i * 0.01, dyMm: 0, tiltDeg: 0 }));
    expect(stillLimits(s).shiftLimitMm).toBe(MIN_SHIFT_LIMIT_MM);
  });
  it('never goes above the ceiling', () => {
    const s = Array.from({ length: 300 }, (_, i) => ({ t: i * 33, dxMm: i % 2 ? 5 : -5, dyMm: 0, tiltDeg: 0 }));
    expect(stillLimits(s).shiftLimitMm).toBe(MAX_SHIFT_LIMIT_MM);
  });
  it('uses the floors with too little data', () => {
    expect(stillLimits([]).shiftLimitMm).toBe(MIN_SHIFT_LIMIT_MM);
  });
});

describe('PartCues', () => {
  it('warns, then says keep still, then halfway, once each', () => {
    const c = new PartCues();
    expect(c.update('warning', 0, 'seeing')).toEqual(['sound_warning']);
    expect(c.update('warning', 0, 'seeing')).toEqual([]);
    expect(c.update('scanning', 0, 'seeing')).toEqual(['keep_still']);
    expect(c.update('scanning', 0.3, 'seeing')).toEqual([]);
    expect(c.update('scanning', 0.5, 'seeing')).toEqual(['halfway']);
    expect(c.update('scanning', 0.8, 'seeing')).toEqual([]);
  });
  it('says waiting once per spell, and lost once', () => {
    const c = new PartCues();
    c.update('scanning', 0, 'seeing');
    expect(c.update('scanning', 0.1, 'gap')).toEqual([]);
    expect(c.update('scanning', 0.1, 'waiting')).toEqual(['waiting']);
    expect(c.update('scanning', 0.1, 'waiting')).toEqual([]);
    expect(c.update('scanning', 0.1, 'lost')).toEqual(['lost']);
    expect(c.update('scanning', 0.1, 'lost')).toEqual([]);
    expect(c.update('scanning', 0.1, 'seeing')).toEqual(['seeing_again']);
    expect(c.update('scanning', 0.1, 'waiting')).toEqual(['waiting']);
  });
  it('does not say halfway while waiting', () => {
    const c = new PartCues();
    c.update('scanning', 0, 'seeing');
    c.update('scanning', 0.5, 'waiting');
    expect(c.update('scanning', 0.5, 'waiting')).toEqual([]);
    expect(c.update('scanning', 0.5, 'seeing')).toEqual(['seeing_again', 'halfway']);
  });
});

describe('words', () => {
  it('says part lengths in words', () => {
    expect(secondsWords(45)).toBe('forty-five seconds');
    expect(secondsWords(60)).toBe('one minute');
    expect(secondsWords(75)).toBe('seventy-five seconds');
    expect(cueWords('keep_still', 45)).toBe('Keep still. This part lasts forty-five seconds.');
  });
  it('never uses judging words', () => {
    const all = (['sound_warning', 'keep_still', 'halfway', 'waiting', 'seeing_again', 'lost'] as const).map((c) => cueWords(c, 45)).join(' ');
    expect(all).not.toMatch(/good job|fail|perfect|ready|great|well done/i);
  });
  it('formats times and distances', () => {
    expect(clockTime(22.7)).toBe('0:22');
    expect(clockTime(75)).toBe('1:15');
    expect(aboutMm(3.4)).toBe('about 3 mm');
    expect(aboutMm(0.6)).toBe('less than 1 mm');
    expect(waitingWords(400)).toBeNull();
    expect(waitingWords(6200)).toBe('Paused for 6 seconds');
    expect(waitingWords(1000)).toBe('Paused for 1 second');
  });
  it('compares without claiming cause', () => {
    expect(compareWords(3, 1)).toBe('One movement this time, three movements before.');
    expect(compareWords(2, 2)).toBe('Both pictures had two movements.');
  });
});

describe('results', () => {
  const record = (poses: Pose[], waitingMs = 0): PartRecord => ({ poses, lineSeconds: 45 / GRID, waitingMs, scanningMs: 45_000 });
  const limits = { shiftLimitMm: 0.5, tiltLimitDeg: 0.3 };

  it('finds no movement in a still picture', () => {
    const r = record(still());
    expect(markMoments(r, limits)).toEqual([]);
    expect(resultSentence([], r)).toBe('No movements changed this picture.');
  });
  it('marks a lasting 3 mm slip with its time and size', () => {
    const poses = still();
    for (let i = 128; i < GRID; i++) poses[i] = { ...STILL_POSE, dxMm: 3 };
    const m = markMoments(record(poses), limits);
    expect(m).toHaveLength(1);
    expect(m[0]!.lasting).toBe(true);
    expect(m[0]!.atSeconds).toBeCloseTo(128 * 45 / GRID, 5);
    expect(m[0]!.sizeMm).toBeCloseTo(3, 5);
    expect(resultSentence(m, record(poses))).toBe('One movement changed this picture, at 0:22.');
  });
  it('names the biggest effect first', () => {
    const r = record(still());
    const a = { startLine: 10, endLine: 12, lasting: false, slip: { ...STILL_POSE }, atSeconds: 2, sizeMm: 1, tiltDeg: 0 };
    const b = { ...a, atSeconds: 22 };
    expect(resultSentence([b, a, a], r)).toBe('Three movements changed this picture. The one at 0:22 changed it most.');
  });
  it('says when there was too much waiting', () => {
    expect(tooMuchWaiting({ waitingMs: 16_000, scanningMs: 45_000 })).toBe(true);
    expect(tooMuchWaiting({ waitingMs: 10_000, scanningMs: 45_000 })).toBe(false);
    expect(resultSentence([], record(still(), 20_000))).toBe("There wasn't enough clear camera time to compare fairly.");
  });
  it('ignores movement under the still limit', () => {
    const poses = still().map((p, i) => ({ ...p, dxMm: i % 2 ? 0.2 : -0.2 }));
    expect(markMoments(record(poses), limits)).toEqual([]);
  });
});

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
