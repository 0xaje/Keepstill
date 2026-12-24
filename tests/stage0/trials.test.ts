import { describe, expect, it } from 'vitest';
import { mmPerUnit } from '../../src/core/movement/pose.ts';
import { analyseHolds, analyseMove, falseKeeps, separateSteps, type MoveTrial } from '../../stage0/analysis.ts';
import { parseRecording, type Line } from '../../stage0/recording.ts';
import { lmLine, seeded, SIMULATED_META, simulatedChest, simulatedFace, toJsonl, transformFace } from '../helpers/simulated.ts';
import { T0, us } from './fixtures.ts';

describe('stage 0 analysis on SIMULATED recordings', () => {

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
