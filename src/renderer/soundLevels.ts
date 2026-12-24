import { type PartSound } from '../core/session/rehearsal.ts';
import type { SoundMode } from './sound.ts';
export const MODE_GAIN: Record<SoundMode, number> = { full: 1, soft: 0.35, silent: 0 };

/**
 * Evens out the part sounds. The user's recording on 22 Dec measured knock -40, buzz -48 and
 * rattle -52 dB, so buzz is raised about 6 dB and rattle about 10 dB. The limiter still caps peaks.
 */
export const PART_GAIN: Record<PartSound | 'tapping', number> = { knock: 1, buzz: 2, rattle: 3, tapping: 1 };

/** Every sound starts low and rises over three seconds (spec section 12). */
export const RISE_S = 3;

export function audioOutput(level: number) {
    const ctx = new AudioContext();
    // A limiter, so no sound jumps in loudness.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.1;
    const master = ctx.createGain();
    master.gain.value = level;
    master.connect(limiter).connect(ctx.destination);
    return { ctx, master };
}
