import { maxAbsDiff } from './fixtures.ts';
import { describe, expect, it } from 'vitest';
import { Fft2, fftShift } from '../../src/core/picture/fft2.ts';
import { seeded } from '../helpers/simulated.ts';

describe('Fft2', () => {
  it('matches a direct Fourier transform on a small grid', () => {
    const n = 8;
    const rnd = seeded(5);
    const data = new Float64Array(2 * n * n).map(() => rnd() - 0.5);
    const copy = data.slice();
    new Fft2(n).forward(data);
    for (const [u, v] of [[0, 0], [1, 2], [7, 3], [4, 4]] as const) {
      let re = 0, im = 0;
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const ph = (-2 * Math.PI * (u * y + v * x)) / n;
          const a = copy[2 * (y * n + x)]!, b = copy[2 * (y * n + x) + 1]!;
          re += a * Math.cos(ph) - b * Math.sin(ph);
          im += a * Math.sin(ph) + b * Math.cos(ph);
        }
      }
      expect(data[2 * (u * n + v)]).toBeCloseTo(re, 9);
      expect(data[2 * (u * n + v) + 1]).toBeCloseTo(im, 9);
    }
  });

  it('inverse undoes forward, and the shift is its own inverse', () => {
    const n = 16;
    const rnd = seeded(9);
    const data = new Float64Array(2 * n * n).map(() => rnd());
    const copy = data.slice();
    const f = new Fft2(n);
    f.forward(data);
    f.inverse(data);
    expect(maxAbsDiff(data, copy)).toBeLessThan(1e-12);
    fftShift(data, n);
    fftShift(data, n);
    expect(maxAbsDiff(data, copy)).toBeLessThan(1e-12);
  });

  it('refuses sizes that are not powers of two', () => {
    expect(() => new Fft2(100)).toThrow();
  });
});
