import { type SensingEvent } from '../shared/messages.ts';
import { BodyState } from './BodyState.ts';

const CHEST_POINTS = 300;

// ---------- signals -------------------------------------------------------------------

export function event(state: BodyState, e: SensingEvent): void {
  const now = performance.now();
  switch (e.k) {
    case 'quality':
      state.face.quality(e.code);
      state.chestStatus.quality(e.code);
      break;
    case 'referencing':
    case 'pose':
      state.face.data(now);
      break;
    case 'chest':
      if (!Number.isFinite(e.v)) break;
      state.chestStatus.data(now);
      state.lastChestAt = now;
      state.motion.push({ t: e.t, v: e.v, stable: e.stable });
      state.buffer.push({ t: e.t, v: e.v });
      // Keep about 40 s: enough for any hold and its delay.
      while (state.buffer.length && state.buffer[0]!.t < e.t - 40_000) state.buffer.shift();
      state.chest.push(e.v);
      if (state.chest.length > CHEST_POINTS) state.chest.splice(0, state.chest.length - CHEST_POINTS);
      break;
    default:
      break;
  }
}
