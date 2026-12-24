import { describe, expect, it } from 'vitest';
import { STILL_POSE, type Pose } from '../../src/core/picture/engine.ts';
import { GRID } from '../../src/core/picture/objects.ts';
import { markMoments, resultSentence, tooMuchWaiting, type PartRecord } from '../../src/core/session/rehearsal.ts';
import { still } from './fixtures.ts';

describe('results', () => {
  const record = (poses: Pose[], waitingMs = 0): PartRecord => ({ poses, lineSeconds: 45 / GRID, waitingMs, scanningMs: 45_000 });
  const limits = { shiftLimitMm: 0.5, tiltLimitDeg: 0.3 };

  it('finds no movement in a still picture', () => {
    const r = record(still());
    expect(markMoments(r, limits)).toEqual([]);
    expect(resultSentence([], r)).toBe('No movements changed this picture.');
  });
  it('marks a lasting 3 mm slip with its time and size', () => {
    const poses = still();
    for (let i = 128; i < GRID; i++) poses[i] = { ...STILL_POSE, dxMm: 3 };
    const m = markMoments(record(poses), limits);
    expect(m).toHaveLength(1);
    expect(m[0]!.lasting).toBe(true);
    expect(m[0]!.atSeconds).toBeCloseTo(128 * 45 / GRID, 5);
    expect(m[0]!.sizeMm).toBeCloseTo(3, 5);
    expect(resultSentence(m, record(poses))).toBe('One movement changed this picture, at 0:22.');
  });
  it('names the biggest effect first', () => {
    const r = record(still());
    const a = { startLine: 10, endLine: 12, lasting: false, slip: { ...STILL_POSE }, atSeconds: 2, sizeMm: 1, tiltDeg: 0 };
    const b = { ...a, atSeconds: 22 };
    expect(resultSentence([b, a, a], r)).toBe('Three movements changed this picture. The one at 0:22 changed it most.');
  });
  it('says when there was too much waiting', () => {
    expect(tooMuchWaiting({ waitingMs: 16_000, scanningMs: 45_000 })).toBe(true);
    expect(tooMuchWaiting({ waitingMs: 10_000, scanningMs: 45_000 })).toBe(false);
    expect(resultSentence([], record(still(), 20_000))).toBe("There wasn't enough clear camera time to compare fairly.");
  });
  it('ignores movement under the still limit', () => {
    const poses = still().map((p, i) => ({ ...p, dxMm: i % 2 ? 0.2 : -0.2 }));
    expect(markMoments(record(poses), limits)).toEqual([]);
  });
});
