import { describe, expect, it } from 'vitest';
import { drawObject, GRID, MM_PER_PIXEL } from '../../src/core/picture/objects.ts';
import { buildPicture, LineScan, lineSeconds, SpectrumCache, STILL_POSE, stillPicture, type Pose } from '../../src/core/picture/engine.ts';
import { pictureDifference } from '../../src/core/picture/undo.ts';
import { simulatedPoses } from '../../src/core/picture/movements.ts';
import { maxAbsDiff } from './fixtures.ts';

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
