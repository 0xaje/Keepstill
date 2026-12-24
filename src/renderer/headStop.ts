import { tick } from './headClock.ts';
import { HeadState } from './HeadState.ts';

/** End the rehearsal here and show the pictures finished so far. */
export function finish(state: HeadState): void {
  halt(state);
  state.stage = 'finished';
  state.io.sound.stopAll();
  state.io.onChange();
  state.io.onFinished();
}

/**
 * Stop at once from any step: sound, voice, the picture and the clock. Finished pictures are kept.
 * The part in progress is dropped; Continue starts it again.
 */
export function stop(state: HeadState): void {
  halt(state);
  state.io.sound.stopAll();
  state.io.voice.stop();
  state.io.pictures.stop();
  state.timer = null;
  state.current = null;
  state.stage = 'stopped';
  state.io.onChange();
}

export function run(state: HeadState): void {
  if (state.tickId !== null) return;
  state.lastTick = performance.now();
  state.tickId = window.setInterval(() => tick(state), 20);
}

export function halt(state: HeadState): void {
  if (state.tickId !== null) window.clearInterval(state.tickId);
  state.tickId = null;
}
