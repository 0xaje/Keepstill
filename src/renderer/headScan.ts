import { BETWEEN_MS, soundForPart } from '../core/session/rehearsal.ts';
import { type SignalStatus } from '../core/session/status.ts';
import { pauseScale } from './prefs.ts';
import { TALK_FRESH_MS } from './headSignals.ts';
import { speakCues } from './headParts.ts';
import { finish } from './headStop.ts';
import { HeadState } from './HeadState.ts';

export function scanTick(state: HeadState, dt: number, s: SignalStatus): void {
  const timer = state.timer!;
  const rec = state.current!;
  speakCues(state, state.cues!.update('scanning', timer.progress, s.state));
  const away = s.state === 'waiting' || s.state === 'lost';
  if (s.running) rec.scanningMs += dt;
  if (away) {
    rec.waitingMs += dt;
    if (!state.openWait) { state.openWait = { atLine: timer.linesDone, ms: 0 }; rec.waits.push(state.openWait); }
    state.openWait.ms += dt;
    // Waiting stops the noise and the picture (spec section 10).
    if (!state.soundQuiet) { state.soundQuiet = true; state.io.sound.quietPart(); }
  } else {
    state.openWait = null;
    if (state.soundQuiet && s.running) { state.soundQuiet = false; state.io.sound.part(soundForPart(state.partIndex)); }
  }
  const now = performance.now();
  for (const pose of timer.advance(dt, s.running)) {
    rec.poses.push(pose);
    rec.breath!.push(now - state.lastChestAt < 1000 ? state.lastChest : Number.NaN);
    rec.talk!.push(state.lastTalkAt > state.lastQuietAt && now - state.lastTalkAt < TALK_FRESH_MS);
    state.io.pictures.line(pose);
  }
  if (timer.complete) {
    state.results.push(rec);
    state.current = null;
    state.timer = null;
    state.io.sound.quietPart();
    if (state.results.length >= state.plan.parts) {
      finish(state);
    } else {
      state.stage = 'between';
      state.betweenLeftMs = BETWEEN_MS * pauseScale();
      state.io.voice.say('That part is finished. Move if you need to.');
    }
  }
}
