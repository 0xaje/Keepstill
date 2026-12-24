import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Rehearsal } from '../src/renderer/rehearsal.ts';
import { BodyRehearsal } from '../src/renderer/bodyRehearsal.ts';
import { HEAD_PLANS } from '../src/core/session/rehearsal.ts';
import { BODY_PLANS } from '../src/core/session/body.ts';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance', 'Date'], now: 0 });
  vi.stubGlobal('window', { setInterval, clearInterval, keepstill: { note: vi.fn() } });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function simulatedSession(body: boolean) {
  const io = {
    pictures: { stop: vi.fn(), line: vi.fn(), startLive: vi.fn() },
    sound: { room: vi.fn(), part: vi.fn(), stopAll: vi.fn(), quietPart: vi.fn() },
    voice: { stop: vi.fn(), say: vi.fn() },
    rebase: vi.fn(), onChange: vi.fn(), onFinished: vi.fn(),
  };
  const bridge = io as unknown as ConstructorParameters<typeof Rehearsal>[2];
  const run = body
    ? new BodyRehearsal(BODY_PLANS.short, 8, 'out', 'seed_pod', bridge)
    : new Rehearsal(HEAD_PLANS.taster, 'seed_pod', bridge);
  run.position();
  const advance = (ms: number) => {
    for (let i = 0; i < ms; i += 40) {
      const t = performance.now();
      run.event({ k: 'pose', t, rx: t, dxMm: 0, dyMm: 0, tiltDeg: 0, inMm: true });
      run.event({ k: 'chest', t, rx: t, v: Math.sin(t * Math.PI / 2000), stable: true });
      vi.advanceTimersByTime(40);
    }
  };
  advance(5000);
  expect(run.snapshot().steady).toBe(true);
  expect(run.snapshot().instruction).toBe('Seeing you. Stay like this.');
  run.positioned();
  return { io, run, advance };
}

it.each([false, true])('SIMULATED Stop cancels the clock and the guide, body=%s', body => {
  const { run, io, advance } = simulatedSession(body);
  advance(45000);
  expect(run.snapshot().stage).toBe('scanning');
  run.stop();
  expect(run.snapshot().stage).toBe('stopped');
  expect(io.voice.stop).toHaveBeenCalled();
  expect(io.sound.stopAll).toHaveBeenCalled();
  expect(io.pictures.stop).toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
  run.position();
  expect(run.snapshot().stage).toBe('position');
  run.stop();
});

it.each([false, true])('SIMULATED complete session builds one picture, body=%s', body => {
  const { run, io, advance } = simulatedSession(body);
  advance(300000);
  expect(run.snapshot().stage).toBe('finished');
  expect(run.results).toHaveLength(1);
  expect(run.results[0]?.poses).toHaveLength(256);
  expect(io.onFinished).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
});
