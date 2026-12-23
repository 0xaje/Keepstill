// The picture engine (SPEC section 11). A scanner gathers a picture as lines of frequency
// data; movement between lines makes them disagree, which creates blur and ghosts.
//
// For each line we take the Fourier transform of the object as it was posed during that
// line, and keep only that one line. Tilt and breathing stretch change the drawing, so the
// object is redrawn and transformed for them (and cached). A shift is applied exactly in
// frequency space (the shift theorem), which equals redrawing the shifted object.
// Lines are collected in order 0..255, so the middle lines, which carry most of the
// picture's overall shape, arrive mid-scan. Real scanners use other orders: describe
// results as true "in this practice picture" only.

import { Fft2, fftShift } from './fft2.ts';
import { drawObject, GRID, MM_PER_PIXEL, type ObjectName } from './objects.ts';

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
function fft2(): Fft2 {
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

/** Collected lines and the picture they make. Lines not yet collected are empty. */
export class PictureBuilder {
  readonly collected = new Float64Array(2 * GRID * GRID);
  private readonly work = new Float64Array(2 * GRID * GRID);
  private readonly row = new Float64Array(2 * GRID);

  constructor(readonly cache: SpectrumCache) {}

  setLine(line: number, pose: Pose): void {
    lineSpectrum(this.cache, pose, line, this.row);
    this.collected.set(this.row, 2 * line * GRID);
  }

  /** Magnitude picture from the lines collected so far. */
  picture(out: Float32Array = new Float32Array(GRID * GRID)): Float32Array {
    this.work.set(this.collected);
    fftShift(this.work, GRID);
    fft2().inverse(this.work);
    for (let i = 0; i < GRID * GRID; i++) out[i] = Math.hypot(this.work[2 * i]!, this.work[2 * i + 1]!);
    return out;
  }
}

/** A live scan: add one pose per line, in order. Store the poses, never the video. */
export class LineScan {
  readonly poses: Pose[] = [];
  private readonly builder: PictureBuilder;

  constructor(readonly cache: SpectrumCache) {
    this.builder = new PictureBuilder(cache);
  }

  get linesDone(): number {
    return this.poses.length;
  }

  get complete(): boolean {
    return this.poses.length === GRID;
  }

  /** Collect the next line. Returns its index. */
  addLine(pose: Pose): number {
    if (this.complete) throw new RangeError('The scan already has all its lines.');
    const line = this.poses.length;
    const p = { ...pose };
    this.poses.push(p);
    this.builder.setLine(line, p);
    return line;
  }

  picture(out?: Float32Array): Float32Array {
    return this.builder.picture(out);
  }
}

/** Build a whole picture from one pose per line (used for undo and comparison). */
export function buildPicture(cache: SpectrumCache, poses: readonly Pose[]): Float32Array {
  if (poses.length !== GRID) throw new RangeError(`buildPicture needs ${GRID} poses, got ${poses.length}`);
  const b = new PictureBuilder(cache);
  poses.forEach((p, line) => b.setLine(line, p));
  return b.picture();
}

/** The picture with no movement at all. */
export function stillPicture(cache: SpectrumCache): Float32Array {
  return buildPicture(cache, Array.from({ length: GRID }, () => ({ ...STILL_POSE })));
}

/** Seconds each line takes for a picture of this length. */
export function lineSeconds(scanSeconds: number): number {
  return scanSeconds / GRID;
}
