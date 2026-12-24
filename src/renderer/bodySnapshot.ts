import { GRID } from '../core/picture/objects.ts';
import { REST_MS } from '../core/session/body.ts';
import { SETTLE_MS } from '../core/session/rehearsal.ts';
import { type SignalStatus } from '../core/session/status.ts';
import { restScale } from './prefs.ts';
import { type Snapshot } from './rehearsal.ts';
import { STEADY_MS } from './bodyClock.ts';
import { CHEST_STATUS, BodyState } from './BodyState.ts';

const UNREADABLE_MS = 90_000;

// ---------- view ----------------------------------------------------------------------

export function snapshot(state: BodyState): Snapshot {
  const now = performance.now();
  const face = state.face.at(now);
  const chest = state.chestStatus.at(now);
  const status: SignalStatus = state.stage === 'position' ? face : chest;
  const elapsed = now - state.phaseStart;
  let leftMs = 0;
  if (state.phase === 'hold') leftMs = state.holdSeconds * 1000 - elapsed;
  if (state.phase === 'rest') leftMs = REST_MS * restScale() - elapsed;
  const instruction = state.stage === 'position'
    ? (face.running && now - state.lastChestAt < CHEST_STATUS.gapMs ? 'Seeing you. Stay like this.'
      : face.running ? 'Tilt the camera so I can see your chest.'
      : face.words === 'Seeing you.' ? 'One moment.' : face.words)
    : status.words;
  return {
    stage: state.stage,
    status,
    instruction,
    steady: state.steadyMs >= STEADY_MS,
    positionMs: now - state.positionStart,
    settleLeftMs: Math.max(0, SETTLE_MS - state.settleDoneMs),
    partIndex: state.partIndex,
    parts: state.plan.parts,
    progress: (state.current?.poses.length ?? 0) / GRID,
    partLeftMs: 0,
    betweenLeftMs: Math.max(0, state.betweenLeftMs),
    lost: state.stage === 'scanning' && (chest.state === 'lost' || face.state === 'lost'),
    chest: [...state.chest],
    body: { phase: state.phase, words: state.words, holdIndex: state.holdIndex, holds: state.plan.holdsPerPart, leftMs: Math.max(0, leftMs) },
    chestUnreadable: state.stage === 'settle' && state.motion.normalHeight === null && now - state.settleStart > UNREADABLE_MS,
  };
}
