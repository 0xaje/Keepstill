import { type SensingEvent } from '../shared/messages.ts';
import { LiveState } from './LiveState.ts';

const CHEST_POINTS = 300; // about 10 s at 30 samples a second

/** Feed every event from the sensing process. */
export function event(state: LiveState, e: SensingEvent): void {
  if (state.phase === 'stopped') return;
  const now = performance.now();
  switch (e.k) {
    case 'quality':
      state.status.quality(e.code);
      break;
    case 'referencing':
      if (state.kind === 'head' && state.phase === 'scanning') state.phase = 'referencing';
      break;
    case 'pose':
      state.head = { dxMm: e.dxMm, dyMm: e.dyMm, tiltDeg: e.tiltDeg, inMm: e.inMm };
      if (state.kind === 'head') {
        if (state.phase === 'referencing') state.phase = 'scanning';
        state.status.data(now);
        state.timer?.sample({ dxMm: e.dxMm, dyMm: e.dyMm, tiltDeg: e.tiltDeg, stretch: 0 });
      }
      break;
    case 'chest': {
      if (!Number.isFinite(e.v)) break;
      state.chest.push(e.v);
      if (state.chest.length > CHEST_POINTS) state.chest.splice(0, state.chest.length - CHEST_POINTS);
      state.chestMotion.push({ t: e.t, v: e.v, stable: e.stable });
      if (state.kind === 'body') {
        const cp = state.chestMotion.current();
        if (cp) {
          if (state.phase === 'learning') state.phase = 'scanning';
          state.status.data(now);
          state.timer?.sample({ dxMm: 0, dyMm: cp.dyMm, tiltDeg: 0, stretch: cp.stretch });
        }
      }
      break;
    }
    case 'rate':
      state.rate = e.stable && Number.isFinite(e.perMin) ? e.perMin : null;
      break;
    default:
      break;
  }
}
