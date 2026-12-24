import { describe, expect, it } from 'vitest';
import { normalBreathHeight } from '../../src/core/breathing/breaths.ts';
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
