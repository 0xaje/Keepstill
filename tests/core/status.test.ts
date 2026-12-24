import { describe, expect, it } from 'vitest';
import { ScanTimer } from '../../src/core/session/scan.ts';
import { StatusTracker } from '../../src/core/session/status.ts';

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
