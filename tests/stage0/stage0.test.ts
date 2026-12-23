import { describe, expect, it } from 'vitest';
import { mmPerUnit } from '../../src/core/movement/pose.ts';
import {
  analyseHolds, analyseMove, analyseStill, clockOf, falseKeeps, separateSteps, summarise, type MoveTrial,
} from '../../stage0/analysis.ts';
import { knockWav } from '../../stage0/noise.ts';
import { buildProtocol, MAX_HOLDS_PER_SESSION, protocolDurationMs, validateOptions } from '../../stage0/protocols.ts';
import { parseRecording, type Line } from '../../stage0/recording.ts';
import { plainWords, validationName } from '../../stage0/wording.ts';
import { lmLine, seeded, SIMULATED_META, simulatedChest, simulatedFace, toJsonl, transformFace } from '../helpers/simulated.ts';

// Every recording built here is SIMULATED and marked so in its meta line.

const T0 = 1_700_000_000_000; // ms
const us = (ms: number) => Math.round(ms * 1000);
const base = { seconds: 60, stepMm: 3, trials: 10, count: 8, holdS: 8, pattern: 'out' as const };

describe('protocols', () => {
  it('never asks for more than eight holds, or holds longer than 10 s', () => {
    expect(validateOptions('holds', { ...base, count: MAX_HOLDS_PER_SESSION + 1 })).toMatch(/1 to 8/);
    expect(validateOptions('holds', { ...base, holdS: 12 })).toMatch(/5, 8 or 10/);
    expect(validateOptions('holds', { ...base, holdS: 6 })).toMatch(/5, 8 or 10/);
    expect(validateOptions('holds', base)).toBeNull();
    expect(() => buildProtocol('holds', { ...base, count: 9 })).toThrow();
  });

  it('rests at least 20 seconds after every hold and settles for 35 s first', () => {
    const steps = buildProtocol('holds', base);
    expect(steps[1]).toMatchObject({ name: 'settle', durationMs: 35_000 });
    const holds = steps.filter((s) => s.name === 'hold');
    expect(holds).toHaveLength(8);
    steps.forEach((s, i) => {
      if (s.name === 'hold') expect(steps[i + 1]).toMatchObject({ name: 'release', durationMs: 20_000 });
    });
  });

  it('uses the breathe-out wording by default', () => {
    const steps = buildProtocol('holds', { ...base, count: 1 });
    expect(steps.slice(2, 5).map((s) => s.say)).toEqual(['Breathe in.', 'Breathe out.', 'Now hold.']);
  });

  it('places "breathe now" between 3 and 7 s of a 10 s hold', () => {
    const steps = buildProtocol('early', { ...base, count: 5 }, seeded(3));
    const cues = steps.filter((s) => s.name === 'breathe_now');
    expect(cues).toHaveLength(5);
    for (const c of cues) {
      expect(c.breatheNowAtS!).toBeGreaterThanOrEqual(3);
      expect(c.breatheNowAtS!).toBeLessThanOrEqual(7);
    }
    const holdPlusCue = steps.filter((s) => s.name === 'hold' || s.name === 'breathe_now').reduce((a, s) => a + s.durationMs, 0);
    expect(holdPlusCue).toBe(5 * 10_000);
  });

  it('builds move trials with the step size on every cue', () => {
    const steps = buildProtocol('move', { ...base, trials: 2, stepMm: 5 });
    expect(steps.filter((s) => s.name === 'move')).toHaveLength(2);
    expect(steps.every((s) => s.name === 'ready' || s.stepMm === 5)).toBe(true);
    expect(protocolDurationMs(steps)).toBe(5000 + 2 * 14_000);
  });
});

describe('wording', () => {
  it('uses the spec words and never blames', () => {
    expect(plainWords(1)).toBe('Move so I can see your face.');
    expect(plainWords(2)).toBe('Only one person in view, please.');
    expect(plainWords(13)).toBe('Move back a little.');
    expect(plainWords(99)).toMatch(/Unknown/);
    expect(validationName(17)).toBe('face_not_forward');
    for (let c = 0; c < 20; c++) expect(plainWords(c)).not.toMatch(/fail|too much|bad/i);
  });
});

describe('noise', () => {
  it('writes a valid WAV that starts silent and never passes the peak', () => {
    const wav = knockWav({ sampleRate: 8000, seconds: 5, peak: 0.35, rate: 4, fadeInSeconds: 3 });
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
    expect(wav.toString('ascii', 8, 12)).toBe('WAVE');
    expect(wav.readUInt32LE(40)).toBe(8000 * 5 * 2);
    expect(wav.readInt16LE(44)).toBe(0);
    let max = 0;
    for (let i = 44; i < wav.length; i += 2) max = Math.max(max, Math.abs(wav.readInt16LE(i)));
    expect(max).toBeLessThanOrEqual(Math.round(0.35 * 32767));
    // Rises over 3 s: the first half second is much quieter than later.
    let early = 0;
    for (let i = 44; i < 44 + 8000; i += 2) early = Math.max(early, Math.abs(wav.readInt16LE(i)));
    expect(early).toBeLessThan(max / 3);
  });
});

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

  function moveRecording(stepMm: number, noiseMm: number, seed: number): string {
    const rnd = seeded(seed);
    const face = simulatedFace({ irisPx: 20 });
    const px = (mm: number) => mm / mmPerUnit(20);
    const lines: Line[] = [SIMULATED_META('move')];
    let t = T0;
    const hold = (ms: number, mm: number) => {
      for (const end = t + ms; t < end; t += 33) {
        lines.push(lmLine(t, transformFace(face, { dx: px(mm + (rnd() - 0.5) * 2 * noiseMm) })));
      }
    };
    lines.push({ k: 'cue', t: us(t), name: 'ready' });
    hold(5000, 0);
    for (let trial = 1; trial <= 10; trial++) {
      lines.push({ k: 'cue', t: us(t), name: 'baseline', trial, stepMm });
      hold(4000, 0);
      lines.push({ k: 'cue', t: us(t), name: 'move', trial, stepMm });
      hold(3000, stepMm / 2);
      lines.push({ k: 'cue', t: us(t), name: 'after', trial, stepMm });
      hold(4000, stepMm);
      lines.push({ k: 'cue', t: us(t), name: 'back', trial, stepMm });
      hold(3000, stepMm / 2);
    }
    return toJsonl(lines);
  }

  it('measures known 3 mm and 5 mm steps and tells them apart', () => {
    const three = analyseMove(parseRecording(moveRecording(3, 0.3, 1)));
    const five = analyseMove(parseRecording(moveRecording(5, 0.3, 2)));
    expect(three.trials).toHaveLength(10);
    for (const t of three.trials) expect(t.measured!).toBeCloseTo(3, 0);
    const sep = separateSteps(three.trials, five.trials)!;
    expect(sep.accuracy).toBe(1);
    expect(sep.smallSeen + sep.largeSeen).toBe(20);
  }, 30_000);

  it('cannot tell steps apart when they overlap', () => {
    const a: MoveTrial[] = [1, 2, 3, 4].map((m, i) => ({ trial: i, expectedMm: 3, measured: m }));
    const b: MoveTrial[] = [1, 2, 3, 4].map((m, i) => ({ trial: i, expectedMm: 5, measured: m }));
    expect(separateSteps(a, b)!.accuracy).toBeLessThan(0.9);
    expect(separateSteps([], b)).toBeNull();
  });

  function holdsRecording(test: 'holds' | 'early', breakAtS: number | null, cameraCode = 0, reliable = true): string {
    const lines: Line[] = [SIMULATED_META(test), { k: 'val', t: us(T0), rx: us(T0), code: cameraCode, hint: '' }];
    const settleEnd = T0 + 35_000;
    const holdStart = settleEnd + 6000;
    const holdS = test === 'early' ? 10 : 8;
    const holdEnd = holdStart + (breakAtS ?? holdS) * 1000;
    lines.push({ k: 'cue', t: us(T0), name: 'settle' });
    lines.push({ k: 'cue', t: us(settleEnd), name: 'prep_in', trial: 1 });
    lines.push({ k: 'cue', t: us(holdStart), name: 'hold', trial: 1, holdS, ...(test === 'early' && { breatheNowAtS: breakAtS ?? 5 }) });
    if (test === 'early') lines.push({ k: 'cue', t: us(holdStart + (breakAtS ?? 5) * 1000), name: 'breathe_now', trial: 1, holdS, breatheNowAtS: breakAtS ?? 5 });
    lines.push({ k: 'cue', t: us(holdStart + holdS * 1000), name: 'release', trial: 1 });
    // SIMULATED trace arrives 1 s late, as the real one did.
    for (const s of simulatedChest(T0, holdStart + 30_000, { held: (t) => t >= holdStart + 1000 && t < holdEnd + 1000 })) {
      lines.push({ k: 'chest', t: us(s.t), v: s.v, stable: reliable });
    }
    return toJsonl(lines);
  }

  it('recognises a kept hold', () => {
    const r = analyseHolds(parseRecording(holdsRecording('holds', null)));
    expect(r.normalHeight).toBeCloseTo(2, 1);
    expect(r.trials[0]!.result.result).toBe('kept');
  });

  it('finds no false keeps while the person breathes normally', () => {
    const r = falseKeeps(parseRecording(holdsRecording('holds', null)), 8000)!;
    expect(r.tried).toBeGreaterThan(10);
    expect(r.kept).toBe(0);
  });

  it('says "not seen" when Presage marks the trace unreliable, and counts nothing as kept', () => {
    const r = analyseHolds(parseRecording(holdsRecording('holds', null, 0, false)));
    expect(r.trials[0]!.result).toEqual({ result: 'not_seen', reason: 'unsure' });
  });

  it('marks a breath broken on cue', () => {
    const r = analyseHolds(parseRecording(holdsRecording('early', 4.2)));
    expect(r.trials[0]!.result.result).toBe('breath');
    expect(r.trials[0]!.markedNearCue).toBe(true);
  });

  it('says "not seen" when the camera could not see, instead of judging', () => {
    const r = analyseHolds(parseRecording(holdsRecording('holds', null, 1)));
    expect(r.trials[0]!.result).toEqual({ result: 'not_seen', reason: 'camera' });
  });
});
