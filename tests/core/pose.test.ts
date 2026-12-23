import { describe, expect, it } from 'vitest';
import {
  computePoseTrack, fitSimilarity, irisWidth, mmPerUnit, pickPoints, STABLE_POINT_INDICES,
  type LandmarkFrame, type Point,
} from '../../src/core/movement/pose.ts';
import { simulatedFace, transformFace } from '../helpers/simulated.ts';

describe('fitSimilarity', () => {
  const ref: Point[] = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }, { x: 0, y: 5 }];

  it('returns no change for identical points', () => {
    const r = fitSimilarity(ref, ref);
    expect(r.dx).toBeCloseTo(0);
    expect(r.dy).toBeCloseTo(0);
    expect(r.rotationDeg).toBeCloseTo(0);
    expect(r.scale).toBeCloseTo(1);
  });

  it('recovers a pure shift', () => {
    const r = fitSimilarity(ref, ref.map((p) => ({ x: p.x + 3, y: p.y - 2 })));
    expect(r.dx).toBeCloseTo(3);
    expect(r.dy).toBeCloseTo(-2);
    expect(r.rotationDeg).toBeCloseTo(0);
  });

  it('recovers rotation and scale about the centre', () => {
    const cur = transformFace(ref, { rotationDeg: 2, scale: 1.05 });
    const r = fitSimilarity(ref, cur);
    expect(r.rotationDeg).toBeCloseTo(2, 6);
    expect(r.scale).toBeCloseTo(1.05, 6);
    expect(r.dx).toBeCloseTo(0, 6);
  });

  it('rejects mismatched or degenerate input', () => {
    expect(() => fitSimilarity(ref, ref.slice(1))).toThrow();
    expect(() => fitSimilarity([{ x: 1, y: 1 }], [{ x: 1, y: 1 }])).toThrow();
    expect(() => fitSimilarity([{ x: 1, y: 1 }, { x: 1, y: 1 }], [{ x: 0, y: 0 }, { x: 2, y: 2 }])).toThrow();
  });
});

describe('points and scale', () => {
  it('picks the stable points and refuses missing ones', () => {
    const face = simulatedFace();
    expect(pickPoints(face, STABLE_POINT_INDICES)).toHaveLength(STABLE_POINT_INDICES.length);
    expect(pickPoints(face.slice(0, 100), STABLE_POINT_INDICES)).toBeNull();
  });

  it('measures iris width only when iris points exist', () => {
    expect(irisWidth(simulatedFace({ irisPx: 20 }))).toBeCloseTo(20);
    expect(irisWidth(simulatedFace().slice(0, 468))).toBeNull();
  });

  it('converts with the typical 11.7 mm iris', () => {
    expect(mmPerUnit(20)).toBeCloseTo(0.585);
    expect(() => mmPerUnit(0)).toThrow();
  });
});

describe('computePoseTrack', () => {
  const frames = (shiftAt: (t: number) => number, opts: { iris?: boolean; resetAt?: number } = {}): LandmarkFrame[] => {
    const face = simulatedFace({ irisPx: 20 });
    const base = opts.iris === false ? face.slice(0, 468) : face;
    const out: LandmarkFrame[] = [];
    for (let t = 0; t <= 4000; t += 33) {
      const mmShift = shiftAt(t);
      out.push({ t, points: transformFace(base, { dx: mmShift / mmPerUnit(20) }), reset: opts.resetAt === t });
    }
    return out;
  };

  it('reports zero for a still face and needs one second to build the reference', () => {
    const track = computePoseTrack(frames(() => 0));
    expect(track.inMillimetres).toBe(true);
    expect(track.samples[0]!.t).toBeGreaterThanOrEqual(1000);
    for (const s of track.samples) expect(s.shift).toBeCloseTo(0, 9);
  });

  it('measures a 3 mm slip in millimetres', () => {
    const track = computePoseTrack(frames((t) => (t > 2000 ? 3 : 0)));
    const last = track.samples.at(-1)!;
    expect(last.dx).toBeCloseTo(3, 6);
    expect(last.shift).toBeCloseTo(3, 6);
  });

  it('falls back to input units without iris points', () => {
    const track = computePoseTrack(frames((t) => (t > 2000 ? 3 : 0), { iris: false }));
    expect(track.inMillimetres).toBe(false);
    expect(track.samples.at(-1)!.dx).toBeCloseTo(3 / mmPerUnit(20), 6);
  });

  it('takes a new reference after a reset', () => {
    const track = computePoseTrack(frames((t) => (t >= 1980 ? 3 : 0), { resetAt: 1980 }));
    expect(track.resets).toEqual([1980]);
    // After the reset the new reference already includes the slip, so the shift is zero again.
    expect(track.samples.at(-1)!.shift).toBeCloseTo(0, 9);
  });

  it('counts frames that lack the stable points', () => {
    const fs = frames(() => 0);
    fs[40] = { t: fs[40]!.t, points: [] };
    expect(computePoseTrack(fs).skipped).toBe(1);
  });
});
