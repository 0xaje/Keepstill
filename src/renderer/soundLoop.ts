import { type Loop } from './sound.ts';

/** Small seeded random numbers, so every sound is the same each time. */
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

export function makeLoop(ctx: BaseAudioContext, kind: Loop): AudioBuffer {
  const sr = ctx.sampleRate;
  const seconds = 1;
  const buf = ctx.createBuffer(1, Math.round(sr * seconds), sr);
  const d = buf.getChannelData(0);
  const rnd = random(kind.length * 7919);
  const add = (start: number, len: number, f: (t: number, i: number) => number) => {
    const s0 = Math.round(start * sr);
    const n = Math.round(len * sr);
    for (let i = 0; i < n && s0 + i < d.length; i++) d[s0 + i]! += f(i / sr, i);
  };
  switch (kind) {
    case 'room': {
      // Soft, low chirp about once a second.
      add(0, 0.35, (t) => 0.25 * Math.sin(2 * Math.PI * (70 * t - 30 * t * t)) * Math.sin(Math.PI * (t / 0.35)));
      break;
    }
    case 'tapping': {
      // Short filtered clicks, four a second.
      for (let k = 0; k < 4; k++) {
        let lp = 0;
        add(k * 0.25, 0.012, (t) => {
          lp += 0.35 * (rnd() * 2 - 1 - lp);
          return 0.6 * lp * Math.exp(-t / 0.003);
        });
      }
      break;
    }
    case 'knock': {
      // 90-140 Hz pulses with a sharp start, four a second.
      const freqs = [90, 120, 105, 140];
      for (let k = 0; k < 4; k++) {
        const f = freqs[k]!;
        add(k * 0.25, 0.18, (t) => 0.8 * Math.sin(2 * Math.PI * f * t) * Math.exp(-t / 0.045));
      }
      break;
    }
    case 'buzz': {
      // A 400-900 Hz pulse train, in bursts.
      for (let k = 0; k < 4; k++) {
        const f0 = 400 + 125 * k;
        let phase = 0;
        add(k * 0.25, 0.16, (t) => {
          phase += (f0 + 400 * (t / 0.16)) / sr;
          const pulse = (phase % 1) < 0.18 ? 1 : -0.22;
          const env = Math.min(1, t / 0.004) * Math.min(1, (0.16 - t) / 0.01);
          return 0.35 * pulse * env;
        });
      }
      break;
    }
    case 'rattle': {
      // Fast rattle: 14 clicks a second.
      for (let k = 0; k < 14; k++) {
        add(k / 14, 0.02, (t) => 0.7 * Math.sin(2 * Math.PI * 1800 * t) * Math.exp(-t / 0.004) + 0.2 * (rnd() * 2 - 1) * Math.exp(-t / 0.002));
      }
      break;
    }
  }
  // Soften the loop seam.
  const edge = Math.round(0.002 * sr);
  for (let i = 0; i < edge; i++) { d[i]! *= i / edge; d[d.length - 1 - i]! *= i / edge; }
  return buf;
}
