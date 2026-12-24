import { describe, expect, it } from 'vitest';
import { ChestMotion } from '../../src/core/breathing/motion.ts';
import { LivePose } from '../../src/core/movement/live.ts';
import { simulatedChest, simulatedFace, transformFace } from '../helpers/simulated.ts';

// Every signal here is SIMULATED.

describe('LivePose', () => {
  const face = simulatedFace({ irisPx: 20 }); // 11.7 mm / 20 px = 0.585 mm per px

  it('waits one second for a reference, then reports shifts in mm, mirrored', () => {
    const lp = new LivePose();
    let out = null;
    for (let t = 0; t < 1000; t += 33) expect(lp.push({ t, points: face })).toBeNull();
    for (let t = 1000; t < 3000; t += 33) out = lp.push({ t, points: transformFace(face, { dx: 10, dy: 5 }) });
    expect(lp.ready).toBe(true);
    expect(out!.inMm).toBe(true);
    // 10 px right in the camera image is 5.85 mm to the person's left, so negative.
    expect(out!.dxMm).toBeCloseTo(-5.85, 1);
    expect(out!.dyMm).toBeCloseTo(2.925, 1);
  });

  it('reports tilt mirrored', () => {
    const lp = new LivePose();
    let out = null;
    for (let t = 0; t < 1000; t += 33) lp.push({ t, points: face });
    for (let t = 1000; t < 3000; t += 33) out = lp.push({ t, points: transformFace(face, { rotationDeg: 2 }) });
    expect(out!.tiltDeg).toBeCloseTo(-2, 1);
  });

  it('takes a new reference on rebase and on an SDK reset', () => {
    const lp = new LivePose();
    for (let t = 0; t < 1100; t += 33) lp.push({ t, points: face });
    expect(lp.ready).toBe(true);
    lp.rebase();
    expect(lp.ready).toBe(false);
    const moved = transformFace(face, { dx: 10 });
    for (let t = 2000; t < 3100; t += 33) lp.push({ t, points: moved });
    expect(lp.push({ t: 3200, points: moved })!.dxMm).toBeCloseTo(0, 6);
    expect(lp.push({ t: 3300, points: face, reset: true })).toBeNull();
    expect(lp.resets).toEqual([3300]);
  });

  it('skips frames without the stable points', () => {
    const lp = new LivePose();
    expect(lp.push({ t: 0, points: face.slice(0, 20) })).toBeNull();
    expect(lp.ready).toBe(false);
  });
});

describe('ChestMotion', () => {
  it('stays quiet until it has learned a normal breath', () => {
    const cm = new ChestMotion();
    for (const s of simulatedChest(0, 3000)) cm.push(s);
    expect(cm.current()).toBeNull();
  });

  it('moves about one breathMm per normal breath, peak to trough', () => {
    const cm = new ChestMotion();
    let lo = Infinity, hi = -Infinity;
    for (const s of simulatedChest(0, 60_000, { amp: 3 })) {
      cm.push(s);
      const p = cm.current();
      if (p && s.t > 45_000) { lo = Math.min(lo, p.dyMm); hi = Math.max(hi, p.dyMm); }
    }
    expect(cm.normalHeight).toBeCloseTo(6, 0);
    expect(hi - lo).toBeGreaterThan(4);
    expect(hi - lo).toBeLessThan(8);
  });

  it('moves the picture much less while the chest is held still', () => {
    const cm = new ChestMotion();
    cm.setNormalHeight(2);
    let lo = Infinity, hi = -Infinity;
    for (const s of simulatedChest(0, 30_000, { held: (t) => t >= 20_000 })) {
      cm.push(s);
      const p = cm.current()!;
      if (s.t > 26_000) { lo = Math.min(lo, p.dyMm); hi = Math.max(hi, p.dyMm); }
    }
    expect(hi - lo).toBeLessThan(0.5);
  });

  it('rejects a non-positive normal height', () => {
    expect(() => new ChestMotion().setNormalHeight(0)).toThrow();
  });
});
