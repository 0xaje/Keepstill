import { describe, expect, it } from 'vitest';
import { fitSimilarity, irisWidth, mmPerUnit, pickPoints, STABLE_POINT_INDICES, type Point } from '../../src/core/movement/pose.ts';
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
