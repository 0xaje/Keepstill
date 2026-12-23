// Generated "low knock" test sound for the noise check (spec sections 12 and 22).
// Original synthesis, no recording copied. Not claimed to match any scanner.

export interface NoiseOptions {
  sampleRate: number;
  seconds: number;
  /** Peak level, 0..1. Kept well under full scale; the person sets the real volume. */
  peak: number;
  /** Knocks per second. */
  rate: number;
  fadeInSeconds: number;
}

export const DEFAULT_NOISE: NoiseOptions = { sampleRate: 22050, seconds: 120, peak: 0.35, rate: 4, fadeInSeconds: 3 };

/** 90–140 Hz pulses with a sharp start, rising from silence over 3 seconds. Mono 16-bit PCM WAV. */
export function knockWav(o: NoiseOptions = DEFAULT_NOISE): Buffer {
  const n = Math.round(o.sampleRate * o.seconds);
  const data = Buffer.alloc(n * 2);
  const period = Math.round(o.sampleRate / o.rate);
  const decay = 0.06 * o.sampleRate;
  const pulseLen = Math.round(0.2 * o.sampleRate);
  for (let i = 0; i < n; i++) {
    const k = Math.floor(i / period);
    const j = i - k * period;
    // Frequency walks through 90..140 Hz so the knocks are not identical.
    const freq = 90 + ((k * 13) % 51);
    let s = 0;
    if (j < pulseLen) s = Math.sin((2 * Math.PI * freq * j) / o.sampleRate) * Math.exp(-j / decay);
    const fade = Math.min(1, i / (o.fadeInSeconds * o.sampleRate));
    // Hard limit: never above the peak.
    const v = Math.max(-o.peak, Math.min(o.peak, s * o.peak * fade));
    data.writeInt16LE(Math.round(v * 32767), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(o.sampleRate, 24);
  header.writeUInt32LE(o.sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}
