import { describe, expect, it } from 'vitest';
import { HEAD_PLANS, soundForPart, stillLimits, MIN_SHIFT_LIMIT_MM, MAX_SHIFT_LIMIT_MM } from '../../src/core/session/rehearsal.ts';

describe('rehearsal plans (spec section 7)', () => {
  it('match the table', () => {
    expect(HEAD_PLANS.taster).toMatchObject({ parts: 1, partSeconds: 45 });
    expect(HEAD_PLANS.short).toMatchObject({ parts: 3, partSeconds: 45 });
    expect(HEAD_PLANS.standard).toMatchObject({ parts: 5, partSeconds: 60 });
    expect(HEAD_PLANS.long).toMatchObject({ parts: 8, partSeconds: 75 });
  });
  it('sounds follow pictures 1-5 and repeat', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(soundForPart)).toEqual(['knock', 'buzz', 'rattle', 'knock', 'buzz', 'knock', 'buzz', 'rattle']);
  });
});

describe('stillLimits', () => {
  it('uses the floor for a very steady camera', () => {
    const s = Array.from({ length: 300 }, (_, i) => ({ t: i * 33, dxMm: 0.01 * Math.sin(i), dyMm: 0, tiltDeg: 0 }));
    expect(stillLimits(s).shiftLimitMm).toBe(MIN_SHIFT_LIMIT_MM);
  });
  it('is about three times the jitter for a noisy camera', () => {
    // Alternating +-0.3 mm: deviation from the 1 s average is 0.3 mm every frame.
    const s = Array.from({ length: 300 }, (_, i) => ({ t: i * 33, dxMm: i % 2 ? 0.3 : -0.3, dyMm: 0, tiltDeg: 0 }));
    const l = stillLimits(s);
    expect(l.jitterMm).toBeCloseTo(0.3, 1);
    expect(l.shiftLimitMm).toBeCloseTo(0.9, 1);
  });
  it('does not count slow drift as jitter', () => {
    const s = Array.from({ length: 1000 }, (_, i) => ({ t: i * 33, dxMm: i * 0.01, dyMm: 0, tiltDeg: 0 }));
    expect(stillLimits(s).shiftLimitMm).toBe(MIN_SHIFT_LIMIT_MM);
  });
  it('never goes above the ceiling', () => {
    const s = Array.from({ length: 300 }, (_, i) => ({ t: i * 33, dxMm: i % 2 ? 5 : -5, dyMm: 0, tiltDeg: 0 }));
    expect(stillLimits(s).shiftLimitMm).toBe(MAX_SHIFT_LIMIT_MM);
  });
  it('uses the floors with too little data', () => {
    expect(stillLimits([]).shiftLimitMm).toBe(MIN_SHIFT_LIMIT_MM);
  });
});
