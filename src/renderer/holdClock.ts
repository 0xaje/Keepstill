import { holdCommands, RELEASE_WORDS, REST_MS, TRACE_DELAY_MS } from '../core/session/body.ts';
import { soundForPart } from '../core/session/rehearsal.ts';
import { restScale } from './prefs.ts';
import { BodyState } from './BodyState.ts';
import { beginHold, sayCommand } from './bodyParts.ts';
import { collectHold } from './collectHold.ts';

/** Wait after release so the delayed trace for the end of the hold has arrived. */
const RELEASE_MS = TRACE_DELAY_MS + 800;

export function holdTick(state: BodyState, now: number, dt: number): void {
  // Person leaves (spec section 17): between holds the scan waits. No new command is given while the
  // chest cannot be seen; after 20 s the screen offers to finish. A hold already under way runs on and
  // is done again if it was not seen.
  // Away when either the chest trace or the face points stop. The chest trace alone can come back
  // flat while nobody is there (seen live 22 Dec), and flat must never be taken as still.
  const s = state.chestStatus.at(now);
  const f = state.face.at(now);
  const away = s.state === 'waiting' || s.state === 'lost' || f.state === 'waiting' || f.state === 'lost';
  if (away && (state.phase === 'commands' || state.phase === 'rest')) {
    state.phaseStart += dt;
    if (state.current) state.current.waitingMs += dt;
    if (!state.waitingNow) {
      state.waitingNow = true;
      if (state.phase === 'commands') state.commandStep = 0;
      state.io.voice.say("I can't see you. The scan will wait.");
    }
    state.words = 'Waiting for you.';
    return;
  }
  if (away && (state.phase === 'hold' || state.phase === 'release')) state.awayInHold = true;
  if (state.waitingNow && !away) {
    state.waitingNow = false;
    state.io.voice.say('Seeing you again.');
    if (state.phase === 'commands') { state.phaseStart = now; sayCommand(state); }
  }
  const elapsed = now - state.phaseStart;
  const commands = holdCommands(state.pattern);
  if (state.phase === 'commands') {
    const step = commands[state.commandStep]!;
    if (elapsed >= step.ms) {
      state.commandStep++;
      state.phaseStart = now;
      sayCommand(state);
      if (state.commandStep === commands.length - 1) {
        // "Now hold."
        state.phase = 'hold';
        state.holdsUsed++; // Count the prompt even if Stop interrupts collection.
        state.holdStartWall = Date.now();
        state.awayInHold = false;
        window.keepstill.note({ k: 'now_hold', part: state.partIndex, hold: state.holdIndex, wall: state.holdStartWall });
        state.io.sound.part(soundForPart(state.partIndex));
      }
    }
    return;
  }
  if (state.phase === 'hold') {
    state.words = 'Hold.';
    if (elapsed >= state.holdSeconds * 1000) {
      state.holdEndWall = Date.now();
      state.phase = 'release';
      state.phaseStart = now;
      state.words = RELEASE_WORDS;
      state.io.sound.quietPart();
      state.io.voice.say(RELEASE_WORDS);
    }
    return;
  }
  if (state.phase === 'release') {
    if (elapsed >= RELEASE_MS) collectHold(state);
    return;
  }
  if (state.phase === 'rest') {
    state.words = 'Breathe normally.';
    if (elapsed >= REST_MS * restScale()) beginHold(state);
  }
}
