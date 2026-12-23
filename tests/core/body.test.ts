import { describe, expect, it } from 'vitest';
import {
  BODY_LIMITS, BODY_PLANS, bodyMomentWords, bodySentence, collectSeconds, holdCommands, holdMovement, holdOfLine,
  holdWindow, HOLD_CHOICES, linesPerHold, markBodyMoments, MAX_HOLDS,
} from '../../src/core/session/body.ts';
import { markMoments } from '../../src/core/session/rehearsal.ts';
import { GRID } from '../../src/core/picture/objects.ts';

const trace = (from: number, to: number, f: (t: number) => number, step = 33) => {
  const out = [];
  for (let t = from; t <= to; t += step) out.push({ t, v: f(t) });
  return out;
};

describe('body plans (spec section 7)', () => {
  it('match the table and limits', () => {
    expect(BODY_PLANS.short).toMatchObject({ parts: 1, holdsPerPart: 4, holdSeconds: 8 });
    expect(BODY_PLANS.standard).toMatchObject({ parts: 2, holdsPerPart: 4, holdSeconds: 10 });
    expect(Math.max(...HOLD_CHOICES)).toBe(10);
    expect(BODY_PLANS.standard.parts * BODY_PLANS.standard.holdsPerPart).toBeLessThanOrEqual(MAX_HOLDS);
    expect(linesPerHold(BODY_PLANS.short) * 4).toBe(GRID);
  });
  it('says the commands in the spec order', () => {
    expect(holdCommands('out').map((c) => c.words)).toEqual(['Breathe in.', 'Breathe out.', 'Now hold.']);
    expect(holdCommands('in').map((c) => c.words)).toEqual(['Breathe in.', 'Now hold.']);
  });
});

describe('holdMovement', () => {
  const normal = 2;
  it('a still chest that slides slowly gives no movement', () => {
    const s = trace(0, 6500, (t) => 1 - t / 10000);
    const m = holdMovement(s, 0, 6500, 64, normal);
    expect(m.seen).toBe(true);
    for (const p of m.poses) expect(Math.abs(p.dyMm)).toBeLessThan(1e-6);
  });
  it('a breath in the middle moves the lines around it', () => {
    const s = trace(0, 6500, (t) => (t > 3000 && t < 4500 ? Math.sin(((t - 3000) / 1500) * Math.PI) * normal : 0));
    const m = holdMovement(s, 0, 6500, 64, normal);
    const mid = m.poses[Math.round((3750 / 6500) * 64)]!;
    expect(mid.dyMm).toBeGreaterThan(3);
    expect(Math.abs(m.poses[2]!.dyMm)).toBeLessThan(1.8);
  });
  it('a gap in the trace means the hold was not seen', () => {
    const s = trace(0, 6500, () => 0).filter((x) => x.t < 2000 || x.t > 3000);
    expect(holdMovement(s, 0, 6500, 64, normal).seen).toBe(false);
  });
  it('no trace means not seen, never still-and-seen', () => {
    const m = holdMovement([], 0, 6500, 64, normal);
    expect(m.seen).toBe(false);
    expect(m.poses).toHaveLength(64);
  });
  it('a breath marks a moment with the body limits', () => {
    const s = trace(0, 6500, (t) => (t > 3000 && t < 4500 ? Math.sin(((t - 3000) / 1500) * Math.PI) * normal : 0));
    const hold = holdMovement(s, 0, 6500, 64, normal).poses;
    const still = holdMovement(trace(0, 6500, () => 0), 0, 6500, 64, normal).poses;
    const poses = [...still, hold, still, still].flat();
    const m = markBodyMoments({ poses, lineSeconds: 0.1, waitingMs: 0, scanningMs: 1 }, 64);
    expect(m).toHaveLength(1);
    expect(m[0]!.endLine).toBeLessThan(128);
    expect(holdOfLine(m[0]!.startLine, 64, 8).hold).toBe(1);
  });
});

describe('hold window (live run, 22 Dec)', () => {
  it('starts 2.5 s after "Now hold", plus the 1 s delay, and ends 0.5 s early', () => {
    expect(holdWindow(10_000, 18_000)).toEqual({ fromT: 13_500, toT: 18_500 });
    expect(collectSeconds(8)).toBe(5);
    expect(collectSeconds(5)).toBe(2);
  });
  it('a still hold with a settling bump at the start and the next breath at the end marks nothing', () => {
    // Shaped like the user's held-still run: "Now hold" at 0, chest still settling until about 3 s
    // (trace time), breath after the hold starting 0.4 s before the delayed hold end.
    const normal = 0.85;
    const f = (t: number) =>
      (t < 3000 ? 0.5 * normal * Math.sin((t / 3000) * Math.PI) : 0)
      + (t > 8600 ? -2 * normal * Math.sin(Math.min(1, (t - 8600) / 800) * Math.PI / 2) : 0)
      + 0.1 * normal * Math.sin(t / 700);
    const s = trace(-2000, 12_000, f);
    const { fromT, toT } = holdWindow(0, 8000);
    const one = holdMovement(s, fromT, toT, 64, normal).poses;
    const m = markBodyMoments({ poses: [one, one, one, one].flat(), lineSeconds: 0.08, waitingMs: 0, scanningMs: 1 }, 64);
    expect(m).toHaveLength(0);
  });
  it('a real breath inside the window is still marked', () => {
    const normal = 0.85;
    const s = trace(-2000, 12_000, (t) => (t > 5000 && t < 6500 ? Math.sin(((t - 5000) / 1500) * Math.PI) * normal : 0));
    const { fromT, toT } = holdWindow(0, 8000);
    const one = holdMovement(s, fromT, toT, 64, normal).poses;
    const still = holdMovement(trace(-2000, 12_000, () => 0), fromT, toT, 64, normal).poses;
    const m = markBodyMoments({ poses: [still, one, still, still].flat(), lineSeconds: 0.08, waitingMs: 0, scanningMs: 1 }, 64);
    expect(m).toHaveLength(1);
    expect(holdOfLine(m[0]!.startLine, 64, 8).hold).toBe(1);
  });
});

describe('body words', () => {
  it('describes, never judges', () => {
    expect(bodyMomentWords(64 + 32, 64, 8)).toBe('Chest moved in hold 2, about 5 seconds in');
    expect(bodySentence([], 64, 8, 0)).toBe('Your chest stayed still during every hold in this picture.');
    expect(bodySentence([70, 200], 64, 8, 0)).toBe('Your chest moved during holds 2 and 4, and that changed this picture.');
    expect(bodySentence([], 64, 8, 1)).toMatch(/couldn't follow your chest for one hold/);
    const all = [bodySentence([1], 64, 8, 0), bodyMomentWords(1, 64, 8)].join(' ');
    expect(all).not.toMatch(/fail|kept|missed|good|perfect|ready/i);
  });
});
