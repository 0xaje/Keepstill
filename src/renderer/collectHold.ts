import { GRID } from '../core/picture/objects.ts';
import { collectSeconds, holdMovement, holdWindow, MAX_HOLDS } from '../core/session/body.ts';
import { BETWEEN_MS } from '../core/session/rehearsal.ts';
import { pauseScale } from './prefs.ts';
import { finish } from './bodyClock.ts';
import { BodyState } from './BodyState.ts';

/** Turn the finished hold's chest movement into its lines. */
export function collectHold(state: BodyState): void {
  const rec = state.current!;
  const { fromT, toT } = holdWindow(state.holdStartWall, state.holdEndWall);
  const normal = state.motion.normalHeight!;
  const read = holdMovement(state.buffer, fromT, toT, state.perHold, normal);
  const m = state.awayInHold ? { ...read, seen: false } : read;
  const lastChance = state.holdsUsed >= MAX_HOLDS;
  window.keepstill.note({
    k: 'hold_read', part: state.partIndex, hold: state.holdIndex, startWall: state.holdStartWall, endWall: state.holdEndWall,
    fromT, toT, seen: m.seen, samples: state.buffer.filter((x) => x.t >= fromT && x.t <= toT).length,
    maxDyMm: Math.max(0, ...m.poses.map((p) => Math.abs(p.dyMm))), normalHeight: normal,
  });
  if (!m.seen && lastChance) {
    // Never substitute an unseen hold with an artificial row of still poses.
    finish(state);
    return;
  }
  if (!m.seen) {
    // Not seen is never treated as still. Do that hold again after the rest.
    state.io.voice.say("I couldn't follow your chest during that hold. We'll do it again after a rest.");
    restOrFinish(state);
    return;
  }
  rec.scanningMs += collectSeconds(state.holdSeconds) * 1000;
  for (const p of m.poses) {
    rec.poses.push(p);
    state.io.pictures.line(p);
  }
  state.holdIndex++;
  if (rec.poses.length >= GRID) {
    state.results.push(rec);
    state.current = null;
    if (lastChance || state.results.length >= state.plan.parts) { finish(state); return; }
    state.stage = 'between';
    state.betweenLeftMs = BETWEEN_MS * pauseScale();
    state.io.voice.say('That part is finished. Move if you need to.');
    return;
  }
  restOrFinish(state);
}

function restOrFinish(state: BodyState): void {
  if (state.holdsUsed >= MAX_HOLDS) {
    // Never more than eight holds in a session (spec section 7).
    state.io.voice.say("That's the most holds for one session.");
    finish(state);
    return;
  }
  state.phase = 'rest';
  state.phaseStart = performance.now();
}
