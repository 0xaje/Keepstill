import { SETTLE_MS, soundForPart, stillLimits, WARNING_MS } from '../core/session/rehearsal.ts';
import { startPart, speakCues } from './headParts.ts';
import { scanTick } from './headScan.ts';
import { instruction } from './headSnapshot.ts';
import { HeadState } from './HeadState.ts';

export const STEADY_MS = 3000;

// ---------- the clock -----------------------------------------------------------------

export function tick(state: HeadState): void {
  const now = performance.now();
  const dt = Math.min(200, now - state.lastTick);
  state.lastTick = now;
  const s = state.status.at(now);
  switch (state.stage) {
    case 'position': {
      state.steadyMs = s.running ? state.steadyMs + dt : 0;
      const words = instruction(state, s);
      if (words !== state.lastInstruction) { state.lastInstruction = words; state.instructionSince = now; }
      // Speak an instruction once it has held for 1.5 s, so the voice does not chatter.
      if (now - state.instructionSince > 1500 && words !== state.spokenInstruction && now - state.positionStart > 6000) {
        state.spokenInstruction = words;
        state.io.voice.say(words);
      }
      break;
    }
    case 'settle': {
      // Settling counts only clear camera time, so it extends by itself when unclear.
      if (s.running) state.settleDoneMs += dt;
      if (state.settleDoneMs >= SETTLE_MS) {
        state.limits = stillLimits(state.settleSamples);
        startPart(state, 0);
      }
      break;
    }
    case 'warning': {
      if (now - state.warningStart >= WARNING_MS) {
        state.stage = 'scanning';
        state.io.sound.part(soundForPart(state.partIndex));
        speakCues(state, state.cues!.update('scanning', 0, s.state));
      }
      break;
    }
    case 'scanning':
      scanTick(state, dt, s);
      break;
    case 'between': {
      state.betweenLeftMs -= dt;
      if (state.betweenLeftMs <= 0) startPart(state, state.results.length);
      break;
    }
    default:
      break;
  }
  state.io.onChange();
}
