import { describe, expect, it } from 'vitest';
import { analyseStill, clockOf, summarise } from '../../stage0/analysis.ts';
import { parseRecording, type Line } from '../../stage0/recording.ts';
import { lmLine, seeded, SIMULATED_META, simulatedFace, toJsonl, transformFace } from '../helpers/simulated.ts';
import { T0, us } from './fixtures.ts';

describe('recording parser', () => {
  it('sorts, removes duplicate samples and counts bad lines', () => {
    const text = toJsonl([
      SIMULATED_META('free'),
      { k: 'chest', t: 2000, v: 1, stable: false },
      { k: 'chest', t: 1000, v: 0, stable: false },
      { k: 'chest', t: 1000, v: 0, stable: false },
    ]) + 'not json\n';
    const rec = parseRecording(text);
    expect(rec.chest.map((c) => c.t)).toEqual([1000, 2000]);
    expect(rec.badLines).toBe(1);
    expect(rec.meta.simulated).toBe(true);
  });

  it('refuses a file with no meta line', () => {
    expect(() => parseRecording('{"k":"chest","t":1,"v":0,"stable":false}\n')).toThrow(/meta/);
  });
});

function stillRecording(jitterPx: number, driftPxPerS = 0): string {
  const rnd = seeded(11);
  const face = simulatedFace({ irisPx: 20 });
  const lines: Line[] = [SIMULATED_META('still'), { k: 'cue', t: us(T0), name: 'still' }];
  for (let t = T0; t <= T0 + 60_000; t += 33) {
    const drift = (driftPxPerS * (t - T0)) / 1000;
    lines.push(lmLine(t, transformFace(face, { dx: drift + (rnd() - 0.5) * 2 * jitterPx, dy: (rnd() - 0.5) * 2 * jitterPx })));
    lines.push({ k: 'pkt', rx: us(t + 120), ts: us(t), fields: ['face.landmarks'], overlapped: 0 });
  }
  return toJsonl(lines);
}

describe('stage 0 analysis on SIMULATED recordings', () => {
  it('meets the jitter goal for a steady face and fails it for a shaky one', () => {
    const steady = analyseStill(parseRecording(stillRecording(0.2)))!;
    expect(steady.units).toBe('mm');
    expect(steady.meetsGoal).toBe(true);
    const shaky = analyseStill(parseRecording(stillRecording(4)))!;
    expect(shaky.meetsGoal).toBe(false);
  });

  it('does not count slow head drift as camera jitter, but reports it', () => {
    // SIMULATED: steady camera, head drifts 0.15 px/s (about 5 mm over the minute at 20 px iris).
    const r = analyseStill(parseRecording(stillRecording(0.2, 0.15)))!;
    expect(r.meetsGoal).toBe(true);
    expect(r.p95Jitter).toBeLessThan(1);
    expect(r.p95Drift).toBeGreaterThan(3);
    expect(r.p95SmoothedShift).toBeGreaterThan(3);
  });

  it('reports delay and shared clock from packet times', () => {
    const c = clockOf(parseRecording(stillRecording(0.2)));
    expect(c.sameClock).toBe(true);
    expect(c.medianDelayMs).toBeCloseTo(120, 0);
  });

  it('summarises points, iris, units and stable flags', () => {
    const s = summarise(parseRecording(stillRecording(0.2)));
    expect(s.simulated).toBe(true);
    expect(s.landmarks.pointsPerFrame).toBe(478);
    expect(s.landmarks.irisPointsPresent).toBe(true);
    expect(s.landmarks.looksLike).toBe('pixels');
    expect(s.landmarks.hz).toBeCloseTo(30.3, 0);
    expect(s.chest.everStable).toBe(false);
  });
});
