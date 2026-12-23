import { describe, expect, it } from 'vitest';
import { breathLine, flagSpans, talkSpans, talkWords } from '../../src/core/session/timeline.ts';
import { clockTime } from '../../src/core/session/rehearsal.ts';

describe('flagSpans', () => {
  it('finds runs, joins short gaps and drops flickers', () => {
    const f = [false, true, true, false, true, true, false, false, false, true, false];
    expect(flagSpans(f)).toEqual([{ start: 1, end: 2 }, { start: 4, end: 5 }, { start: 9, end: 9 }]);
    expect(flagSpans(f, 1, 1)).toEqual([{ start: 1, end: 5 }, { start: 9, end: 9 }]);
    expect(flagSpans(f, 2, 1)).toEqual([{ start: 1, end: 5 }]);
    expect(flagSpans([])).toEqual([]);
  });
});

describe('breathLine', () => {
  it('scales to 0..1 and keeps gaps', () => {
    const v = [0, 1, 2, Number.NaN, 4, 2, 0, 1, 2, 3];
    const b = breathLine(v)!;
    expect(b[0]).toBe(0);
    expect(b[4]).toBe(1);
    expect(Number.isNaN(b[3]!)).toBe(true);
  });
  it('gives nothing when the chest was hardly read', () => {
    expect(breathLine([1, Number.NaN, Number.NaN, Number.NaN, Number.NaN])).toBeNull();
  });
});

describe('talkWords', () => {
  it('says when and roughly how long', () => {
    expect(talkWords({ start: 50, end: 79 }, 0.2, clockTime)).toBe('Possible talking at 0:10, about 6 seconds');
  });
});

describe('talkSpans (22 Dec: Presage marks short bursts while people are silent)', () => {
  const ls = 0.176;
  const run = (n: number, from: number, total = 256) => Array.from({ length: total }, (_, i) => i >= from && i < from + n);
  it('drops bursts shorter than 1.5 s, like those in a silent run', () => {
    // 0.6 s burst, the longest seen while silent.
    expect(talkSpans(run(4, 50), ls)).toEqual([]);
  });
  it('keeps 2 s of talking, like counting aloud', () => {
    expect(talkSpans(run(12, 100), ls)).toEqual([{ start: 100, end: 111 }]);
  });
  it('does not join scattered bursts into one long span', () => {
    const f = Array.from({ length: 256 }, (_, i) => i % 12 < 3);
    expect(talkSpans(f, ls)).toEqual([]);
  });
});
