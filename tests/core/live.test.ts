import { describe, expect, it } from 'vitest';
import { ChestMotion } from '../../src/core/breathing/motion.ts';
import { LivePose } from '../../src/core/movement/live.ts';
import { ScanTimer } from '../../src/core/session/scan.ts';
import { StatusTracker } from '../../src/core/session/status.ts';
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

describe('StatusTracker', () => {
  it('runs with fresh data, holds briefly, then waits, then is lost', () => {
    const st = new StatusTracker();
    expect(st.at(0)).toMatchObject({ state: 'waiting', running: false, words: 'Waiting for the camera.' });
    st.data(1000);
    expect(st.at(1100)).toMatchObject({ state: 'seeing', running: true });
    expect(st.at(1200)).toMatchObject({ state: 'gap', running: false });
    expect(st.at(1400)).toMatchObject({ state: 'waiting', running: false, words: 'Move so I can see your face.' });
    expect(st.at(21_300)).toMatchObject({ state: 'waiting' });
    expect(st.at(21_500)).toMatchObject({ state: 'lost', running: false });
    st.data(22_000);
    expect(st.at(22_010).state).toBe('seeing');
  });

  it('waits with plain words when the camera reports a problem', () => {
    const st = new StatusTracker();
    st.data(0);
    st.quality(2);
    expect(st.at(10)).toMatchObject({ state: 'waiting', words: 'Only one person in view, please.' });
  });

  it('keeps running during excessive motion, because movement is part of the picture', () => {
    const st = new StatusTracker();
    st.data(0);
    st.quality(12);
    expect(st.at(10).running).toBe(true);
  });
});

describe('ScanTimer', () => {
  it('collects one averaged pose per line', () => {
    const sc = new ScanTimer(100, 4);
    sc.sample({ dxMm: 1, dyMm: 0, tiltDeg: 0, stretch: 0 });
    sc.sample({ dxMm: 3, dyMm: 2, tiltDeg: 1, stretch: 0.01 });
    const lines = sc.advance(100, true);
    expect(lines).toEqual([{ dxMm: 2, dyMm: 1, tiltDeg: 0.5, stretch: 0.005 }]);
    expect(sc.linesDone).toBe(1);
  });

  it('repeats the last pose for a line with no new data, and stops at the end', () => {
    const sc = new ScanTimer(100, 3);
    sc.sample({ dxMm: 4, dyMm: 0, tiltDeg: 0, stretch: 0 });
    const lines = sc.advance(1000, true);
    expect(lines).toHaveLength(3);
    expect(lines[2]!.dxMm).toBe(4);
    expect(sc.complete).toBe(true);
    expect(sc.advance(1000, true)).toEqual([]);
  });

  it('pauses while not running and drops poses from the pause', () => {
    const sc = new ScanTimer(100, 4);
    sc.sample({ dxMm: 9, dyMm: 0, tiltDeg: 0, stretch: 0 });
    expect(sc.advance(500, false)).toEqual([]);
    expect(sc.linesDone).toBe(0);
    sc.sample({ dxMm: 1, dyMm: 0, tiltDeg: 0, stretch: 0 });
    expect(sc.advance(100, true)[0]!.dxMm).toBe(1);
  });

  it('rejects a non-positive line time', () => {
    expect(() => new ScanTimer(0)).toThrow();
  });
});
