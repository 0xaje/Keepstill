import { type Pose } from '../core/picture/engine.ts';
import { type SensingEvent } from '../shared/messages.ts';
import { HeadState } from './HeadState.ts';

export const TALK_FRESH_MS = 300;

const CHEST_POINTS = 300;

// ---------- signals -------------------------------------------------------------------

export function event(state: HeadState, e: SensingEvent): void {
  const now = performance.now();
  switch (e.k) {
    case 'quality':
      state.status.quality(e.code);
      break;
    case 'referencing':
      // Face points are arriving; only the position check counts that as seeing.
      if (state.stage === 'position') state.status.data(now);
      break;
    case 'pose':
      state.status.data(now);
      if (state.stage === 'settle' && state.status.at(now).running) {
        state.settleSamples.push({ t: e.t, dxMm: e.dxMm, dyMm: e.dyMm, tiltDeg: e.tiltDeg });
      }
      if (state.stage === 'scanning') state.timer?.sample({ dxMm: e.dxMm, dyMm: e.dyMm, tiltDeg: e.tiltDeg, stretch: 0 } satisfies Pose);
      break;
    case 'chest':
      if (Number.isFinite(e.v)) {
        state.chest.push(e.v);
        if (state.chest.length > CHEST_POINTS) state.chest.splice(0, state.chest.length - CHEST_POINTS);
        state.lastChest = e.v;
        state.lastChestAt = now;
      }
      break;
    case 'talking':
      if (e.detected) state.lastTalkAt = now;
      else state.lastQuietAt = now;
      break;
    default:
      break;
  }
}
