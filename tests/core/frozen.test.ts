import { describe, expect, it } from 'vitest';
import { FrozenDetector } from '../../src/core/movement/frozen.ts';

// SIMULATED poses. The pattern copies what the live run of 23 Dec showed: a still person differs by about
// 0.02 mm a frame; after they left, Presage repeated one position exactly.
const live = (i: number) => ({ dxMm: 0.3 * Math.sin(i * 0.7) + 0.01 * i, dyMm: 0.2 * Math.cos(i * 0.9), tiltDeg: 0.05 * Math.sin(i) });

describe('FrozenDetector (Presage repeating face points after the face left)', () => {
  it('never fires for a live face, however still', () => {
    const d = new FrozenDetector();
    for (let i = 0; i < 3000; i++) expect(d.push(live(i))).toBe(false);
  });

  it('fires after 15 identical frames, about half a second', () => {
    const d = new FrozenDetector();
    for (let i = 0; i < 100; i++) d.push(live(i));
    const stuck = { dxMm: -365.31, dyMm: 88.46, tiltDeg: -49.66 };
    const seen: boolean[] = [];
    for (let i = 0; i < 20; i++) seen.push(d.push(stuck));
    // The first stuck frame differs from the live one before it; 15 repeats after it trip the detector.
    expect(seen.indexOf(true)).toBe(15);
    expect(seen.slice(15).every(Boolean)).toBe(true);
  });

  it('treats differences below a millionth as the same (floating-point noise)', () => {
    const d = new FrozenDetector();
    for (let i = 0; i < 20; i++) d.push({ dxMm: 1 + (i % 2) * 1e-12, dyMm: 2, tiltDeg: 3 });
    expect(d.frozen).toBe(true);
  });

  it('clears on the first frame that moves again, and on reset', () => {
    const d = new FrozenDetector();
    for (let i = 0; i < 20; i++) d.push({ dxMm: 1, dyMm: 2, tiltDeg: 3 });
    expect(d.frozen).toBe(true);
    expect(d.push({ dxMm: 1.05, dyMm: 2, tiltDeg: 3 })).toBe(false);
    for (let i = 0; i < 20; i++) d.push({ dxMm: 1, dyMm: 2, tiltDeg: 3 });
    d.reset();
    expect(d.frozen).toBe(false);
  });

  it('a short repeat of 5 frames, the longest seen from a real face, does not fire', () => {
    const d = new FrozenDetector();
    for (let i = 0; i < 50; i++) d.push(live(i));
    for (let i = 0; i < 6; i++) expect(d.push({ dxMm: 9, dyMm: 9, tiltDeg: 9 })).toBe(false);
  });
});
