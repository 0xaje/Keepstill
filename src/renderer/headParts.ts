import { lineSeconds } from '../core/picture/engine.ts';
import { cueWords, PartCues } from '../core/session/rehearsal.ts';
import { ScanTimer } from '../core/session/scan.ts';
import { run, halt } from './headStop.ts';
import { HeadState } from './HeadState.ts';

// ---------- steps ---------------------------------------------------------------------

/** Begin (or come back to) the position check. The camera must already be on. */
export function position(state: HeadState): void {
  halt(state);
  state.stage = 'position';
  state.status.reset();
  state.steadyMs = 0;
  state.positionStart = performance.now();
  state.spokenInstruction = '';
  state.io.voice.say('Sit back, with your head supported if you can. You can stop at any time with the space bar.');
  run(state);
}

/** The person is in place. Settle first, unless settling already finished in this rehearsal. */
export function positioned(state: HeadState): void {
  if (state.limits) startPart(state, state.results.length);
  else settle(state);
}

function settle(state: HeadState): void {
  state.stage = 'settle';
  state.settleDoneMs = 0;
  state.settleSamples = [];
  state.status.reset();
  state.io.rebase();
  state.io.sound.room();
  state.io.voice.say("Breathe normally. I'm learning how still you sit.");
}

export function startPart(state: HeadState, i: number): void {
  state.partIndex = i;
  state.stage = 'warning';
  state.warningStart = performance.now();
  state.status.reset();
  // A new head reference for each picture (spec section 10), gathered during the warning.
  state.io.rebase();
  state.timer = new ScanTimer(lineSeconds(state.plan.partSeconds) * 1000);
  state.cues = new PartCues();
  state.current = { poses: [], lineSeconds: lineSeconds(state.plan.partSeconds), waitingMs: 0, scanningMs: 0, waits: [], breath: [], talk: [] };
  state.openWait = null;
  state.soundQuiet = false;
  state.io.pictures.startLive(state.object);
  state.io.sound.room();
  state.io.sound.part('tapping');
  speakCues(state, state.cues.update('warning', 0, 'seeing'));
}

/** Between pictures: go on without waiting for the countdown. */
export function continueNow(state: HeadState): void {
  if (state.stage === 'between') startPart(state, state.results.length);
}

export function speakCues(state: HeadState, cues: ReturnType<PartCues['update']>): void {
  for (const c of cues) state.io.voice.say(cueWords(c, state.plan.partSeconds));
}
