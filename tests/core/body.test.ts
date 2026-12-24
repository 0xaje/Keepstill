import { trace } from './fixtures.ts';
import { describe, expect, it } from 'vitest';
import { BODY_PLANS, holdCommands, holdMovement, holdOfLine, HOLD_CHOICES, linesPerHold, markBodyMoments, MAX_HOLDS } from '../../src/core/session/body.ts';
import { GRID } from '../../src/core/picture/objects.ts';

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
