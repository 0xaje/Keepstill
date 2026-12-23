import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OneEuroFilter } from '../../src/core/movement/oneEuro.ts';
import { mean, median, percentile, standardDeviation } from '../../src/core/stats.ts';

describe('stats', () => {
  it('computes mean, median, percentile and SD', () => {
    expect(mean([1, 2, 3])).toBe(2);
    expect(median([5, 1, 3])).toBe(3);
    expect(percentile([0, 10], 95)).toBeCloseTo(9.5);
    expect(standardDeviation([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138, 3);
    expect(Number.isNaN(mean([]))).toBe(true);
    expect(() => percentile([1], 101)).toThrow();
  });
});

describe('OneEuroFilter', () => {
  it('passes a constant through and settles on a step', () => {
    const f = new OneEuroFilter();
    for (let t = 0; t < 1000; t += 33) expect(f.filter(5, t)).toBeCloseTo(5);
    let v = 0;
    for (let t = 1000; t < 4000; t += 33) v = f.filter(8, t);
    expect(v).toBeCloseTo(8, 2);
  });

  it('smooths noise', () => {
    const f = new OneEuroFilter();
    const outs: number[] = [];
    for (let i = 0; i < 300; i++) outs.push(f.filter(i % 2 ? 1 : -1, i * 33));
    expect(Math.max(...outs.slice(100).map(Math.abs))).toBeLessThan(0.5);
  });

  it('ignores repeated times and can reset', () => {
    const f = new OneEuroFilter();
    f.filter(1, 0);
    expect(f.filter(100, 0)).toBe(1);
    f.reset();
    expect(f.filter(100, 0)).toBe(100);
  });
});

describe('src/core boundary', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? files(p) : [p];
    });

  it('never imports Electron, React or Presage', () => {
    for (const f of files('src/core')) {
      const text = readFileSync(f, 'utf8');
      expect(text, f).not.toMatch(/from\s+['"](electron|react|react-dom|@smartspectra\/[^'"]*)['"]/);
      expect(text, f).not.toMatch(/require\(\s*['"](electron|react|@smartspectra)/);
    }
  });
});
