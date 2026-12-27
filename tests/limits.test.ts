import { afterEach, expect, it, vi } from 'vitest';
import { BODY_PLANS, MAX_HOLDS } from '../src/core/session/body.ts';
import { BodyState } from '../src/renderer/BodyState.ts';
import { collectHold } from '../src/renderer/collectHold.ts';
import { startPart } from '../src/renderer/bodyParts.ts';
import { holdTick } from '../src/renderer/holdClock.ts';
import { LiveState } from '../src/renderer/LiveState.ts';
import { stop } from '../src/renderer/testScan.ts';
import { event } from '../src/renderer/testSignals.ts';

afterEach(() => vi.unstubAllGlobals());

function makeState() {
  vi.stubGlobal('window', { keepstill: { note: vi.fn() } });
  const io = {
    pictures: { line: vi.fn(), startLive: vi.fn() },
    sound: { part: vi.fn(), room: vi.fn(), stopAll: vi.fn() },
    voice: { say: vi.fn() }, onFinished: vi.fn(),
  };
  const s = new BodyState(BODY_PLANS.standard, 8, 'in', 'seed_pod',
    io as unknown as ConstructorParameters<typeof BodyState>[4]);
  s.motion.setNormalHeight(1);
  s.holdsUsed = MAX_HOLDS - 1;
  startPart(s, 0);
  const now = s.phaseStart + 3600;
  s.face.data(now);
  s.chestStatus.data(now);
  holdTick(s, now, 20);
  expect(s.phase).toBe('hold');
  expect(s.holdsUsed).toBe(MAX_HOLDS);
  return s;
}

it('never issues a ninth hold after an interrupted eighth prompt', () => {
  const s = makeState();
  startPart(s, 0);
  expect(s.stage).toBe('finished');
  expect(s.io.pictures.startLive).toHaveBeenCalledTimes(1);
});

it.each([true, false])('at the limit only a measured last hold can finish part one, seen=%s', seen => {
  const s = makeState();
  s.current!.poses = Array.from({ length: 192 }, () => ({ dxMm: 0, dyMm: 0, tiltDeg: 0, stretch: 0 }));
  s.holdEndWall = s.holdStartWall + 8000;
  if (seen) for (let t = 0; t <= 9000; t += 40) s.buffer.push({ t: s.holdStartWall + t, v: 1 });
  collectHold(s);
  expect(s.stage).toBe('finished');
  expect(s.results).toHaveLength(seen ? 1 : 0);
  expect(s.io.pictures.line).toHaveBeenCalledTimes(seen ? 64 : 0);
  expect(s.io.onFinished).toHaveBeenCalledOnce();
});

it('clears live test calibration and ignores late data after Stop', () => {
  const s = new LiveState(vi.fn(), vi.fn());
  s.chestMotion.setNormalHeight(3);
  stop(s);
  event(s, { k: 'chest', t: 100, rx: 100, v: 1, stable: true });
  expect(s.chestMotion.normalHeight).toBeNull();
  expect(s.chest).toEqual([]);
});
