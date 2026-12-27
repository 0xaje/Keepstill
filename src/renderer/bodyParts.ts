import { holdCommands, MAX_HOLDS } from '../core/session/body.ts';
import { run, halt, finish } from './bodyClock.ts';
import { BodyState } from './BodyState.ts';

// ---------- steps ---------------------------------------------------------------------

export function position(state: BodyState): void {
  halt(state);
  state.stage = 'position';
  state.face.reset();
  state.chestStatus.reset();
  state.lastChestAt = -Infinity;
  state.chest.length = state.buffer.length = 0;
  state.waitingNow = false;
  state.steadyMs = 0;
  state.positionStart = performance.now();
  state.io.voice.say('Sit back, with your head supported if you can. You can stop at any time with the space bar.');
  run(state);
}

export function positioned(state: BodyState): void {
  if (state.motion.normalHeight !== null) startPart(state, state.results.length);
  else settle(state);
}

function settle(state: BodyState): void {
  state.stage = 'settle';
  state.settleDoneMs = 0;
  state.settleStart = performance.now();
  state.chestStatus.reset();
  state.io.sound.room();
  state.io.voice.say("Breathe normally. I'm learning how you breathe.");
}

export function startPart(state: BodyState, i: number): void {
  if (state.holdsUsed >= MAX_HOLDS) { finish(state); return; }
  state.partIndex = i;
  state.stage = 'scanning';
  state.holdIndex = 0;
  state.current = { poses: [], lineSeconds: state.lineSecondsValue, waitingMs: 0, scanningMs: 0, waits: [], notSeenHolds: 0 };
  state.io.pictures.startLive(state.object);
  state.io.sound.room();
  beginHold(state);
}

export function beginHold(state: BodyState): void {
  state.phase = 'commands';
  state.commandStep = 0;
  state.phaseStart = performance.now();
  sayCommand(state);
}

export function sayCommand(state: BodyState): void {
  const c = holdCommands(state.pattern)[state.commandStep]!;
  state.words = c.words;
  state.io.voice.say(c.words);
}

export function continueNow(state: BodyState): void {
  if (state.stage === 'between') startPart(state, state.results.length);
}
