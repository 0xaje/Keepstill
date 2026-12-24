import { Fft2, fftShift } from './fft2.ts';
import { drawObject, GRID, MM_PER_PIXEL, type ObjectName } from './objects.ts';

export * from './pictureBuilder.ts';

export interface Pose {
  /** Sideways shift, mm, positive = right in the picture. */
  dxMm: number;
  /** Up-down shift, mm, positive = down in the picture. */
  dyMm: number;
  /** Tilt, degrees, positive = clockwise. */
  tiltDeg: number;
  /** Height change from breathing, as a fraction (0.01 = 1% taller). */
  stretch: number;
}

export const STILL_POSE: Readonly<Pose> = Object.freeze({ dxMm: 0, dyMm: 0, tiltDeg: 0, stretch: 0 });

/** Tilt and stretch are rounded to these steps so repeated poses reuse one transform. */
export const TILT_STEP_DEG = 0.1;

export const STRETCH_STEP = 0.001;

const fftBySize = new Map<number, Fft2>();

export function fft2(): Fft2 {
  let f = fftBySize.get(GRID);
  if (!f) {
    f = new Fft2(GRID);
    fftBySize.set(GRID, f);
  }
  return f;
}

/** Caches the centred spectrum of the object for each (tilt, stretch) step. */
export class SpectrumCache {
  private readonly map = new Map<string, Float64Array>();
  /** Transforms computed so far (for speed checks). */
  computed = 0;

  constructor(readonly object: ObjectName, private readonly capacity = 96) {}

  spectrum(tiltDeg: number, stretch: number): Float64Array {
    const qt = Math.round(tiltDeg / TILT_STEP_DEG);
    const qs = Math.round(stretch / STRETCH_STEP);
    const key = `${qt}|${qs}`;
    const hit = this.map.get(key);
    if (hit) {
      // Refresh its place for least-recently-used eviction.
      this.map.delete(key);
      this.map.set(key, hit);
      return hit;
    }
    const image = drawObject(this.object, qt * TILT_STEP_DEG, qs * STRETCH_STEP);
    const data = new Float64Array(2 * GRID * GRID);
    for (let i = 0; i < image.length; i++) data[2 * i] = image[i]!;
    fft2().forward(data);
    fftShift(data, GRID);
    this.computed++;
    this.map.set(key, data);
    if (this.map.size > this.capacity) this.map.delete(this.map.keys().next().value!);
    return data;
  }
}

/** One line (row) of frequency data for a pose, written into `out` (2 * GRID values). */
export function lineSpectrum(cache: SpectrumCache, pose: Pose, line: number, out = new Float64Array(2 * GRID)): Float64Array {
  if (!Number.isInteger(line) || line < 0 || line >= GRID) throw new RangeError(`line must be 0..${GRID - 1}`);
  const spec = cache.spectrum(pose.tiltDeg, pose.stretch);
  const sx = pose.dxMm / MM_PER_PIXEL;
  const sy = pose.dyMm / MM_PER_PIXEL;
  const ky = line - GRID / 2;
  const base = 2 * line * GRID;
  for (let c = 0; c < GRID; c++) {
    const kx = c - GRID / 2;
    const ph = (-2 * Math.PI * (kx * sx + ky * sy)) / GRID;
    const cr = Math.cos(ph), ci = Math.sin(ph);
    const re = spec[base + 2 * c]!, im = spec[base + 2 * c + 1]!;
    out[2 * c] = re * cr - im * ci;
    out[2 * c + 1] = re * ci + im * cr;
  }
  return out;
}
