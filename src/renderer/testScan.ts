import { ChestMotion } from '../core/breathing/motion.ts';
import { lineSeconds } from '../core/picture/engine.ts';
import { type ObjectName } from '../core/picture/objects.ts';
import { ScanTimer } from '../core/session/scan.ts';
import { type ScanKind, type LiveView } from './liveSession.ts';
import { LiveState } from './LiveState.ts';

/** Start one picture. */
export function begin(state: LiveState, kind: ScanKind, object: ObjectName, scanSeconds: number): void {
  end(state);
  state.kind = kind;
  state.status.reset();
  state.timer = new ScanTimer(lineSeconds(scanSeconds) * 1000);
  state.pictures.onLive = (data, lines) => state.onPicture(data, state.scale, lines);
  void state.pictures.scale(object).then((s) => { state.scale = s; });
  state.pictures.startLive(object);
  if (kind === 'head') {
    state.phase = 'referencing';
    state.onRebase();
  } else {
    state.phase = state.chestMotion.normalHeight === null ? 'learning' : 'scanning';
  }
  state.lastTick = performance.now();
  state.tickTimer = window.setInterval(() => tick(state), 20);
}

/** Stop at once: no more lines, no more picture work. The picture so far stays on screen. */
export function stop(state: LiveState): void {
  end(state);
  state.phase = 'stopped';
  // No stale numbers once the camera is off.
  state.head = null;
  state.rate = null;
  state.chest.length = 0;
  state.chestMotion = new ChestMotion();
  state.status.reset();
}

function end(state: LiveState): void {
  if (state.tickTimer !== null) window.clearInterval(state.tickTimer);
  state.tickTimer = null;
  state.pictures.stop();
}

function tick(state: LiveState): void {
  const now = performance.now();
  const dt = now - state.lastTick;
  state.lastTick = now;
  if (!state.timer || state.phase !== 'scanning') return;
  const lines = state.timer.advance(dt, state.status.at(now).running);
  for (const pose of lines) state.pictures.line(pose);
  if (state.timer.complete) {
    state.phase = 'done';
    if (state.tickTimer !== null) window.clearInterval(state.tickTimer);
    state.tickTimer = null;
  }
}

export function view(state: LiveState): LiveView {
  const now = performance.now();
  let status = state.status.at(now);
  if (state.phase === 'referencing') status = { state: 'waiting', running: false, words: 'Hold still for a moment.' };
  if (state.phase === 'learning') status = { state: 'waiting', running: false, words: "Breathe normally. I'm learning how you breathe." };
  return {
    phase: state.phase,
    status,
    progress: state.timer?.progress ?? 0,
    linesDone: state.timer?.linesDone ?? 0,
    head: state.head,
    ratePerMin: state.rate,
    chest: [...state.chest],
  };
}
