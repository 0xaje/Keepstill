// SIMULATED movement patterns, made by code, for tests, the no-camera demo labels and
// engine checks. None of these come from a person. Anything shown from them must say SIMULATED.

import { GRID } from './objects.ts';
import { STILL_POSE, type Pose } from './engine.ts';

export type SimulatedPattern =
  | { kind: 'still' }
  | { kind: 'slip'; atLine: number; dxMm: number; dyMm?: number }
  | { kind: 'tilt'; atLine: number; tiltDeg: number }
  | { kind: 'twitch'; atLine: number; lines: number; dxMm: number }
  | { kind: 'breathing'; periodLines: number; stretch: number; dyMm: number };

export function simulatedPoses(pattern: SimulatedPattern, lines = GRID): Pose[] {
  return Array.from({ length: lines }, (_, i) => {
    const p: Pose = { ...STILL_POSE };
    switch (pattern.kind) {
      case 'still':
        break;
      case 'slip':
        if (i >= pattern.atLine) { p.dxMm = pattern.dxMm; p.dyMm = pattern.dyMm ?? 0; }
        break;
      case 'tilt':
        if (i >= pattern.atLine) p.tiltDeg = pattern.tiltDeg;
        break;
      case 'twitch':
        if (i >= pattern.atLine && i < pattern.atLine + pattern.lines) p.dxMm = pattern.dxMm;
        break;
      case 'breathing': {
        const s = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / pattern.periodLines);
        p.stretch = pattern.stretch * s;
        p.dyMm = pattern.dyMm * s;
        break;
      }
    }
    return p;
  });
}
