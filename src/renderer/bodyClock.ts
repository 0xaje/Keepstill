import { SETTLE_MS } from '../core/session/rehearsal.ts';
import { CHEST_STATUS, BodyState } from './BodyState.ts';
import { holdTick } from './holdClock.ts';
import { startPart } from './bodyParts.ts';

export const STEADY_MS = 3000;

export function finish(state: BodyState): void {
  halt(state);
  state.stage = 'finished';
  state.io.sound.stopAll();
  state.io.onFinished();
}

export function stop(state: BodyState): void {
  halt(state);
  state.io.sound.stopAll();
  state.io.voice.stop();
  state.io.pictures.stop();
  state.current = null;
  state.stage = 'stopped';
}

export function run(state: BodyState): void {
  if (state.tickId !== null) return;
  state.lastTick = performance.now();
  state.tickId = window.setInterval(() => tick(state), 20);
}

export function halt(state: BodyState): void {
  if (state.tickId !== null) window.clearInterval(state.tickId);
  state.tickId = null;
}

// ---------- the clock -----------------------------------------------------------------

function tick(state: BodyState): void {
  const now = performance.now();
  const dt = Math.min(200, now - state.lastTick);
  state.lastTick = now;
  switch (state.stage) {
    case 'position': {
      const ok = state.face.at(now).running && now - state.lastChestAt < CHEST_STATUS.gapMs;
      state.steadyMs = ok ? state.steadyMs + dt : 0;
      break;
    }
    case 'settle': {
      if (state.chestStatus.at(now).running) state.settleDoneMs += dt;
      // Settling extends by itself until the normal breath is known.
      if (state.settleDoneMs >= SETTLE_MS && state.motion.normalHeight !== null) startPart(state, 0);
      break;
    }
    case 'scanning':
      holdTick(state, now, dt);
      break;
    case 'between':
      state.betweenLeftMs -= dt;
      if (state.betweenLeftMs <= 0) startPart(state, state.results.length);
      break;
    default:
      break;
  }
}
