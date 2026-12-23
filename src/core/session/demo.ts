// The no-camera demo's SIMULATED movement (spec feature 15). Pure, so it can be tested.

import { STILL_POSE, type Pose } from '../picture/engine.ts';
import { GRID } from '../picture/objects.ts';

export const DEMO_SECONDS = 30;

/** The demo's limits: the same size as a typical real person's (stage 2 runs). */
export const DEMO_LIMITS = { shiftLimitMm: 1.5, tiltLimitDeg: 0.8 };

/**
 * SIMULATED movement: still, a one-second twitch at about 0:08, a 3 mm slip at about 0:17 that stays,
 * and a small tilt near the end. Made up by the app, never anyone's real movement.
 */
export function demoPoses(): Pose[] {
  return Array.from({ length: GRID }, (_, i) => {
    const p: Pose = { ...STILL_POSE };
    if (i >= 68 && i < 77) p.dxMm = 4;
    if (i >= 145) p.dxMm += 3;
    if (i >= 220) p.tiltDeg = 2;
    // A little camera jitter, so it looks like a real reading (SIMULATED).
    p.dxMm += 0.15 * Math.sin(i * 1.7);
    p.dyMm += 0.12 * Math.cos(i * 2.3);
    return p;
  });
}

