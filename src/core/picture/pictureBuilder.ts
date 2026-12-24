import { fftShift } from './fft2.ts';
import { GRID } from './objects.ts';
import { type Pose, STILL_POSE, fft2, SpectrumCache, lineSpectrum } from './engine.ts';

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
