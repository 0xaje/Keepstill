import { describe, expect, it } from 'vitest';
import { lineSeconds } from '../../src/core/picture/engine.ts';
import { GRID } from '../../src/core/picture/objects.ts';
import { DEMO_LIMITS, DEMO_SECONDS, demoPoses } from '../../src/core/session/demo.ts';
import { markMoments } from '../../src/core/session/rehearsal.ts';

describe('no-camera demo (SIMULATED)', () => {
  const record = { poses: demoPoses(), lineSeconds: lineSeconds(DEMO_SECONDS), waitingMs: 0, scanningMs: DEMO_SECONDS * 1000 };
  it('has one pose per line', () => {
    expect(record.poses).toHaveLength(GRID);
  });
  it('shows exactly the three made-up movements: a twitch, a slip that stays, and a tilt', () => {
    const m = markMoments(record, DEMO_LIMITS);
    expect(m).toHaveLength(3);
    expect(m[0]!.startLine).toBe(68);
    expect(m[0]!.lasting).toBe(false);
    expect(m[1]!.startLine).toBe(145);
    expect(m[1]!.lasting).toBe(true);
    expect(m[2]!.startLine).toBe(220);
    expect(m[2]!.tiltDeg).toBeGreaterThan(1.5);
  });
  it('is the same every time', () => {
    expect(demoPoses()).toEqual(demoPoses());
  });
});
