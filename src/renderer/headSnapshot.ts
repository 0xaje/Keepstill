import { SETTLE_MS } from '../core/session/rehearsal.ts';
import { type SignalStatus } from '../core/session/status.ts';
import { type Snapshot } from './sessionTypes.ts';
import { STEADY_MS } from './headClock.ts';
import { HeadState } from './HeadState.ts';

export function instruction(state: HeadState, s: SignalStatus): string {
  if (s.running) return 'Seeing you. Stay like this.';
  return s.words === 'Seeing you.' ? 'One moment.' : s.words;
}

export function snapshot(state: HeadState): Snapshot {
  const now = performance.now();
  const s = state.status.at(now);
  const timer = state.timer;
  return {
    stage: state.stage,
    status: s,
    instruction: instruction(state, s),
    steady: state.steadyMs >= STEADY_MS,
    positionMs: now - state.positionStart,
    settleLeftMs: Math.max(0, SETTLE_MS - state.settleDoneMs),
    partIndex: state.partIndex,
    parts: state.plan.parts,
    progress: state.stage === 'scanning' || state.stage === 'warning' ? timer?.progress ?? 0 : 0,
    partLeftMs: timer ? (timer.totalLines - timer.linesDone) * timer.lineMs : 0,
    betweenLeftMs: Math.max(0, state.betweenLeftMs),
    lost: state.stage === 'scanning' && s.state === 'lost',
    chest: [...state.chest],
  };
}
