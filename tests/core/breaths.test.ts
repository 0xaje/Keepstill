import { describe, expect, it } from 'vitest';
import { DEFAULT_HOLD, evaluateHold, normalBreathHeight, wobble } from '../../src/core/breathing/breaths.ts';
import { simulatedChest } from '../helpers/simulated.ts';

// All traces here are SIMULATED sine waves.

describe('normalBreathHeight', () => {
  it('finds the peak-to-trough height of regular breaths', () => {
    const r = normalBreathHeight(simulatedChest(0, 35_000, { amp: 2 }));
    expect(r).not.toBeNull();
    expect(r!.height).toBeCloseTo(4, 1);
    expect(r!.breaths).toBeGreaterThanOrEqual(5);
  });

  it('ignores slow drift when finding breaths', () => {
    const base = simulatedChest(0, 35_000, { amp: 1 });
    const drifting = base.map((s) => ({ t: s.t, v: s.v + s.t / 20_000 }));
    expect(normalBreathHeight(drifting)!.height).toBeCloseTo(2, 0);
  });

  it('refuses when there are fewer than five breaths', () => {
    expect(normalBreathHeight(simulatedChest(0, 12_000))).toBeNull();
    expect(normalBreathHeight([])).toBeNull();
  });
});

describe('evaluateHold', () => {
  const H = 2; // normal height of an amp-1 sine
  const holdStart = 10_000;
  const LATE = 1000; // SIMULATED traces arrive 1 s late, as the real one did
  const heldFor = (ms: number) => (t: number) => t >= holdStart + LATE && t < holdStart + LATE + ms;

  it('keeps a held breath, judging the trace 1 s late', () => {
    const r = evaluateHold(simulatedChest(0, 30_000, { held: heldFor(8000) }), H, holdStart, holdStart + 8000);
    // Judged from 3 s after "hold" to the release, read 1 s late: 6 s of an 8 s hold.
    expect(r).toEqual({ result: 'kept', heldMs: 6000 });
  });

  it('keeps a 5 s hold too', () => {
    expect(evaluateHold(simulatedChest(0, 30_000, { held: heldFor(5000) }), H, holdStart, holdStart + 5000).result).toBe('kept');
  });

  it('keeps a hold whose trace slides smoothly back toward zero, as the real filtered trace does', () => {
    const trace = simulatedChest(0, 30_000, { held: heldFor(8000) }).map((s) => {
      const inHold = s.t >= holdStart + LATE && s.t < holdStart + LATE + 8000;
      return { t: s.t, v: inHold ? s.v * Math.exp(-(s.t - holdStart - LATE) / 3000) : s.v };
    });
    expect(evaluateHold(trace, H, holdStart, holdStart + 8000).result).toBe('kept');
  });

  it('marks an early breath and says when, in real time', () => {
    const r = evaluateHold(simulatedChest(0, 30_000, { held: heldFor(5000) }), H, holdStart, holdStart + 10_000);
    expect(r.result).toBe('breath');
    if (r.result === 'breath') {
      expect(r.breathAtMs).toBeGreaterThan(5000);
      // A breath shows once it bends the line: up to about 3 s after it starts.
      expect(r.breathAtMs).toBeLessThan(8000);
    }
  });

  it('marks normal breathing that never stopped as a breath', () => {
    expect(evaluateHold(simulatedChest(0, 30_000), H, holdStart, holdStart + 8000).result).toBe('breath');
  });

  it('still marks a breath when it comes on top of a slide', () => {
    const trace = simulatedChest(0, 30_000, { held: heldFor(4000) }).map((s) => ({ t: s.t, v: s.v + s.t / 2000 }));
    expect(evaluateHold(trace, H, holdStart, holdStart + 8000).result).toBe('breath');
  });

  it('says "not seen" for a gap, never "missed"', () => {
    const trace = simulatedChest(0, 30_000, { held: () => true }).filter((s) => s.t < 14_000 || s.t > 15_000);
    expect(evaluateHold(trace, H, holdStart, holdStart + 8000)).toEqual({ result: 'not_seen', reason: 'gap' });
  });

  it('says "not seen" when the hold is too short to judge', () => {
    expect(evaluateHold(simulatedChest(0, 30_000, { held: () => true }), H, holdStart, holdStart + 3000))
      .toEqual({ result: 'not_seen', reason: 'too_short' });
  });

  it('says "not seen" (unclear) for a wobble between 30% and 45%, never "kept"', () => {
    // Period 2 s, amplitude 0.36: every 2 s window wobbles between 32% and 41% of H after the slide is removed.
    const trace = simulatedChest(0, 30_000, { amp: 0.36, periodMs: 2000 });
    expect(evaluateHold(trace, H, holdStart, holdStart + 8000)).toEqual({ result: 'not_seen', reason: 'unclear' });
  });

  it('measures the wobble left after removing a straight-line slide', () => {
    const line = Array.from({ length: 61 }, (_, i) => ({ t: i * 33, v: 5 + i * 0.1 }));
    expect(wobble(line, 0, 60)).toBeCloseTo(0, 9);
    const bent = line.map((s, i) => ({ t: s.t, v: s.v + (i === 30 ? 1 : 0) }));
    expect(wobble(bent, 0, 60)).toBeGreaterThan(0.9);
  });

  it('never says "kept" when no full window could be judged', () => {
    const still = simulatedChest(0, 30_000, { held: () => true });
    // 5 s hold judged from 4 s with a 2 s window: exactly one window long, so nothing complete to judge.
    const opt = { ...DEFAULT_HOLD, settleMs: 3000 };
    expect(evaluateHold(still, H, holdStart, holdStart + 5000, opt)).toEqual({ result: 'not_seen', reason: 'too_short' });
  });

  it('does not judge a hold when Presage marks the trace unreliable', () => {
    const unsure = simulatedChest(0, 30_000, { held: heldFor(8000) }).map((s) => ({ ...s, stable: false }));
    expect(evaluateHold(unsure, H, holdStart, holdStart + 8000)).toEqual({ result: 'not_seen', reason: 'unsure' });
    const breathingUnsure = simulatedChest(0, 30_000).map((s) => ({ ...s, stable: false }));
    expect(evaluateHold(breathingUnsure, H, holdStart, holdStart + 8000)).toEqual({ result: 'not_seen', reason: 'unsure' });
    const reliable = simulatedChest(0, 30_000, { held: heldFor(8000) }).map((s) => ({ ...s, stable: true }));
    expect(evaluateHold(reliable, H, holdStart, holdStart + 8000).result).toBe('kept');
  });

  it('rejects a non-positive normal height', () => {
    expect(() => evaluateHold([], 0, 0, 10_000)).toThrow();
  });
});
