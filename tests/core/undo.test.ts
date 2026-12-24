import { describe, expect, it } from 'vitest';
import { buildPicture, SpectrumCache, stillPicture } from '../../src/core/picture/engine.ts';
import { findMoments, pictureDifference, rankMoments, undoMoment, undoMoments } from '../../src/core/picture/undo.ts';
import { simulatedPoses } from '../../src/core/picture/movements.ts';
import { seeded } from '../helpers/simulated.ts';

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
