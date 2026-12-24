import { describe, expect, it } from 'vitest';
import { computePoseTrack, mmPerUnit, type LandmarkFrame } from '../../src/core/movement/pose.ts';
import { simulatedFace, transformFace } from '../helpers/simulated.ts';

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
