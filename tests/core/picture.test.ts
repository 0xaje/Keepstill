// All movement in these tests is SIMULATED.

import { describe, expect, it } from 'vitest';
import { Fft2, fftShift } from '../../src/core/picture/fft2.ts';
import { drawObject, GRID, MM_PER_PIXEL, OBJECT_NAMES } from '../../src/core/picture/objects.ts';
import {
  buildPicture, LineScan, lineSeconds, SpectrumCache, STILL_POSE, stillPicture, type Pose,
} from '../../src/core/picture/engine.ts';
import { findMoments, pictureDifference, rankMoments, undoMoment, undoMoments } from '../../src/core/picture/undo.ts';
import { simulatedPoses } from '../../src/core/picture/movements.ts';
import { seeded } from '../helpers/simulated.ts';

const maxAbsDiff = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]! - b[i]!));
  return m;
};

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

describe('hidden objects', () => {
  it('are three different original drawings that stay inside the field', () => {
    const pics = OBJECT_NAMES.map((name) => drawObject(name));
    for (const p of pics) {
      let sum = 0, edge = 0, min = Infinity, max = -Infinity;
      for (let i = 0; i < p.length; i++) {
        min = Math.min(min, p[i]!);
        max = Math.max(max, p[i]!);
        sum += p[i]!;
        const r = Math.floor(i / GRID), c = i % GRID;
        if (r < 8 || r > GRID - 9 || c < 8 || c > GRID - 9) edge += p[i]!;
      }
      expect(min).toBeGreaterThanOrEqual(0);
      expect(max).toBeLessThanOrEqual(1);
      expect(sum).toBeGreaterThan(1000);
      // A clear margin, so shifts of a few mm never wrap around the edge.
      expect(edge).toBe(0);
    }
    expect(maxAbsDiff(pics[0]!, pics[1]!)).toBeGreaterThan(0.5);
    expect(maxAbsDiff(pics[1]!, pics[2]!)).toBeGreaterThan(0.5);
  });

  it('turns clockwise for positive tilt and grows taller with stretch', () => {
    // The watch's crown is straight up; tilted 90 degrees clockwise it points right.
    const upright = drawObject('pocket_watch');
    const turned = drawObject('pocket_watch', 90);
    const crownUp = upright[(GRID / 2 - Math.round(78 / MM_PER_PIXEL)) * GRID + GRID / 2]!;
    const crownRight = turned[(GRID / 2) * GRID + GRID / 2 + Math.round(78 / MM_PER_PIXEL)]!;
    expect(crownUp).toBeGreaterThan(0.5);
    expect(crownRight).toBeGreaterThan(0.5);
    const tall = drawObject('seed_pod', 0, 0.05);
    const rowJustOutside = GRID / 2 - Math.round(74 / MM_PER_PIXEL);
    expect(upright.length).toBe(tall.length);
    expect(drawObject('seed_pod')[rowJustOutside * GRID + GRID / 2]).toBe(0);
    expect(tall[rowJustOutside * GRID + GRID / 2]).toBeGreaterThan(0.5);
  });
});

describe('picture engine', () => {
  const cache = new SpectrumCache('seed_pod');
  const clean = stillPicture(cache);

  it('gives the clean drawing when the person is still', () => {
    // Rounding in the transforms is far below anything visible (values run 0 to 1).
    expect(maxAbsDiff(clean, drawObject('seed_pod'))).toBeLessThan(1e-6);
  });

  it('moves the whole picture, without blur, when the person is shifted for every line', () => {
    const shifted = buildPicture(cache, simulatedPoses({ kind: 'slip', atLine: 0, dxMm: 4 * MM_PER_PIXEL }));
    const img = drawObject('seed_pod');
    const rolled = new Float32Array(img.length);
    for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) rolled[r * GRID + c + 4 - (c + 4 >= GRID ? GRID : 0)] = img[r * GRID + c]!;
    expect(maxAbsDiff(shifted, rolled)).toBeLessThan(1e-6);
  });

  it('gives the same picture every time for the same movement', () => {
    const poses = simulatedPoses({ kind: 'twitch', atLine: 120, lines: 6, dxMm: 4 });
    const a = buildPicture(cache, poses);
    const b = buildPicture(new SpectrumCache('seed_pod'), poses);
    expect(maxAbsDiff(a, b)).toBe(0);
  });

  it('builds line by line to the same result as a full rebuild', () => {
    const poses = simulatedPoses({ kind: 'slip', atLine: 100, dxMm: 3 });
    const scan = new LineScan(cache);
    for (const p of poses.slice(0, 128)) scan.addLine(p);
    const half = scan.picture();
    expect(scan.linesDone).toBe(128);
    expect(pictureDifference(half, clean, clean)).toBeGreaterThan(0.05);
    for (const p of poses.slice(128)) scan.addLine(p);
    expect(scan.complete).toBe(true);
    expect(() => scan.addLine(STILL_POSE)).toThrow();
    expect(maxAbsDiff(scan.picture(), buildPicture(cache, poses))).toBeLessThan(1e-6);
  });

  it('a twitch in the middle changes the picture far more than the same twitch at the start', () => {
    const mid = pictureDifference(buildPicture(cache, simulatedPoses({ kind: 'twitch', atLine: 125, lines: 6, dxMm: 4 })), clean, clean);
    const start = pictureDifference(buildPicture(cache, simulatedPoses({ kind: 'twitch', atLine: 2, lines: 6, dxMm: 4 })), clean, clean);
    expect(mid).toBeGreaterThan(5 * start);
  });

  it('every simulated movement changes the picture, and a bigger slip changes it more', () => {
    const d = (p: Pose[]) => pictureDifference(buildPicture(cache, p), clean, clean);
    const slip1 = d(simulatedPoses({ kind: 'slip', atLine: 128, dxMm: 1 }));
    const slip3 = d(simulatedPoses({ kind: 'slip', atLine: 128, dxMm: 3 }));
    expect(slip1).toBeGreaterThan(0.02);
    expect(slip3).toBeGreaterThan(slip1);
    expect(d(simulatedPoses({ kind: 'tilt', atLine: 128, tiltDeg: 2 }))).toBeGreaterThan(0.05);
    expect(d(simulatedPoses({ kind: 'breathing', periodLines: 23, stretch: 0.02, dyMm: 2 }))).toBeGreaterThan(0.05);
  });

  it('reuses transforms for repeated poses', () => {
    const c = new SpectrumCache('pocket_watch');
    buildPicture(c, simulatedPoses({ kind: 'tilt', atLine: 100, tiltDeg: 2 }));
    expect(c.computed).toBe(2);
    buildPicture(c, simulatedPoses({ kind: 'tilt', atLine: 50, tiltDeg: 2.04 }));
    expect(c.computed).toBe(2);
  });

  it('knows how long a line takes', () => {
    expect(lineSeconds(45)).toBeCloseTo(0.1758, 3);
  });
});

describe('moments and undo', () => {
  const cache = new SpectrumCache('pocket_watch');
  const clean = stillPicture(cache);

  it('finds a brief twitch as one moment that does not last', () => {
    const m = findMoments(simulatedPoses({ kind: 'twitch', atLine: 120, lines: 6, dxMm: 4 }));
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ startLine: 120, endLine: 125, lasting: false });
  });

  it('finds a slip that stays as a lasting moment with its size', () => {
    const m = findMoments(simulatedPoses({ kind: 'slip', atLine: 90, dxMm: 3 }));
    expect(m).toHaveLength(1);
    expect(m[0]!.lasting).toBe(true);
    expect(m[0]!.slip.dxMm).toBeCloseTo(3);
  });

  it('finds nothing in still poses or in movement under the still limit', () => {
    expect(findMoments(simulatedPoses({ kind: 'still' }))).toEqual([]);
    const rnd = seeded(2);
    const jitter = simulatedPoses({ kind: 'still' }).map((p) => ({ ...p, dxMm: (rnd() - 0.5) * 0.4 }));
    expect(findMoments(jitter)).toEqual([]);
  });

  it('undoing a twitch, a slip or a tilt returns the clean picture', () => {
    for (const poses of [
      simulatedPoses({ kind: 'twitch', atLine: 120, lines: 6, dxMm: 4 }),
      simulatedPoses({ kind: 'slip', atLine: 90, dxMm: 3 }),
      simulatedPoses({ kind: 'tilt', atLine: 140, tiltDeg: 2 }),
    ]) {
      const moments = findMoments(poses);
      expect(moments.length).toBeGreaterThan(0);
      const repaired = buildPicture(cache, undoMoments(poses, moments));
      expect(pictureDifference(repaired, clean, clean)).toBeLessThan(1e-6);
    }
  });

  it('removing every movement in a busy scan returns the clean picture', () => {
    const poses = simulatedPoses({ kind: 'still' });
    for (let i = 30; i < 36; i++) poses[i]!.dxMm = 3;
    for (let i = 100; i < 256; i++) poses[i]!.dyMm = -2;
    for (let i = 180; i < 184; i++) poses[i]!.tiltDeg = 1.5;
    const moments = findMoments(poses);
    expect(moments).toHaveLength(3);
    const repaired = buildPicture(cache, undoMoments(poses, moments));
    expect(pictureDifference(repaired, clean, clean)).toBeLessThan(1e-6);
  });

  it('undo leaves the original poses untouched', () => {
    const poses = simulatedPoses({ kind: 'slip', atLine: 90, dxMm: 3 });
    const before = JSON.stringify(poses);
    undoMoment(poses, findMoments(poses)[0]!);
    expect(JSON.stringify(poses)).toBe(before);
  });

  it('ranks the moment that changed the picture most first', () => {
    const poses = simulatedPoses({ kind: 'still' });
    for (let i = 5; i < 11; i++) poses[i]!.dxMm = 4; // near the start: small effect
    for (let i = 125; i < 131; i++) poses[i]!.dxMm = 4; // mid-scan: large effect
    const ranked = rankMoments(cache, poses, findMoments(poses));
    expect(ranked).toHaveLength(2);
    expect(ranked[0]!.moment.startLine).toBe(125);
    expect(ranked[0]!.effect).toBeGreaterThan(ranked[1]!.effect);
  });
});
