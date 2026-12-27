import { describe, expect, it } from 'vitest';
import { bodyMomentWords, bodySentence, collectSeconds, holdMovement, holdOfLine, holdWindow, markBodyMoments } from '../../src/core/session/body.ts';
import { trace } from './fixtures.ts';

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
    expect(bodySentence([], 64, 8, 0)).toBe('No chest movement reached the marking threshold during these holds.');
    expect(bodySentence([70, 200], 64, 8, 0)).toBe('Your chest moved during holds 2 and 4, and that changed this picture.');
    expect(bodySentence([], 64, 8, 1)).toMatch(/couldn't follow your chest for one hold/);
    const all = [bodySentence([1], 64, 8, 0), bodyMomentWords(1, 64, 8)].join(' ');
    expect(all).not.toMatch(/fail|kept|missed|good|perfect|ready/i);
  });
});
