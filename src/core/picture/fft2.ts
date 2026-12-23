// Two-dimensional Fourier transform built on fft.js (MIT, Fedor Indutny).
// Data is interleaved complex: [re0, im0, re1, im1, ...], row-major, n rows of n values.

import FFT from 'fft.js';

export class Fft2 {
  private readonly fft: FFT;
  private readonly inBuf: number[];
  private readonly outBuf: number[];

  constructor(readonly n: number) {
    if (n < 2 || (n & (n - 1)) !== 0) throw new RangeError('Fft2: size must be a power of two');
    this.fft = new FFT(n);
    this.inBuf = this.fft.createComplexArray();
    this.outBuf = this.fft.createComplexArray();
  }

  /** Forward transform, in place. */
  forward(data: Float64Array): void {
    this.pass(data, false);
  }

  /** Inverse transform, in place, scaled by 1/n² so inverse(forward(x)) = x. */
  inverse(data: Float64Array): void {
    this.pass(data, true);
  }

  private pass(data: Float64Array, inverse: boolean): void {
    const n = this.n;
    if (data.length !== 2 * n * n) throw new RangeError('Fft2: data must hold n*n complex values');
    const a = this.inBuf, b = this.outBuf;
    const run = () => (inverse ? this.fft.inverseTransform(b, a) : this.fft.transform(b, a));
    for (let r = 0; r < n; r++) {
      const o = 2 * r * n;
      for (let i = 0; i < 2 * n; i++) a[i] = data[o + i]!;
      run();
      for (let i = 0; i < 2 * n; i++) data[o + i] = b[i]!;
    }
    for (let c = 0; c < n; c++) {
      for (let r = 0; r < n; r++) {
        const o = 2 * (r * n + c);
        a[2 * r] = data[o]!;
        a[2 * r + 1] = data[o + 1]!;
      }
      run();
      for (let r = 0; r < n; r++) {
        const o = 2 * (r * n + c);
        data[o] = b[2 * r]!;
        data[o + 1] = b[2 * r + 1]!;
      }
    }
  }
}

/** Swap quadrants so the zero frequency sits at (n/2, n/2). Its own inverse for even n. In place. */
export function fftShift(data: Float64Array | Float32Array, n: number): void {
  const h = n / 2;
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < n; c++) {
      const c2 = (c + h) % n;
      const i = 2 * (r * n + c);
      const j = 2 * ((r + h) * n + c2);
      const re = data[i]!, im = data[i + 1]!;
      data[i] = data[j]!; data[i + 1] = data[j + 1]!;
      data[j] = re; data[j + 1] = im;
    }
  }
}
