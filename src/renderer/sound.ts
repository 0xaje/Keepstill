// Scanner sounds, all generated here with Web Audio (spec section 12). No recordings are used,
// and the noise is not claimed to match any particular scanner.

import type { PartSound } from '../core/session/rehearsal.ts';

export type SoundMode = 'full' | 'soft' | 'silent';
type Loop = 'room' | 'tapping' | PartSound;

const MODE_GAIN: Record<SoundMode, number> = { full: 1, soft: 0.35, silent: 0 };
/**
 * Evens out the part sounds. The user's recording on 22 Dec measured knock -40, buzz -48 and
 * rattle -52 dB, so buzz is raised about 6 dB and rattle about 10 dB. The limiter still caps peaks.
 */
const PART_GAIN: Record<PartSound | 'tapping', number> = { knock: 1, buzz: 2, rattle: 3, tapping: 1 };
/** Every sound starts low and rises over three seconds (spec section 12). */
const RISE_S = 3;

/** Small seeded random numbers, so every sound is the same each time. */
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function makeLoop(ctx: BaseAudioContext, kind: Loop): AudioBuffer {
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

export class ScannerSound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private buffers = new Map<Loop, AudioBuffer>();
  private playing = new Map<'room' | 'part', { src: AudioBufferSourceNode; gain: GainNode; kind: Loop }>();
  private modeValue: SoundMode = 'soft';
  private volumeValue = 0.3;

  get mode(): SoundMode { return this.modeValue; }
  get volume(): number { return this.volumeValue; }

  setMode(mode: SoundMode): void { this.modeValue = mode; this.applyLevel(0.2); }
  setVolume(v: number): void { this.volumeValue = Math.min(1, Math.max(0, v)); this.applyLevel(0.1); }

  private level(): number {
    // Square the slider so its lower half gives fine control of quiet sounds.
    return MODE_GAIN[this.modeValue] * this.volumeValue ** 2;
  }

  private ensure(): AudioContext {
    if (this.ctx && this.master) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    }
    const ctx = new AudioContext();
    // A limiter, so no sound jumps in loudness.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.1;
    const master = ctx.createGain();
    master.gain.value = this.level();
    master.connect(limiter).connect(ctx.destination);
    this.ctx = ctx;
    this.master = master;
    return ctx;
  }

  private applyLevel(seconds: number): void {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(this.level(), now + seconds);
  }

  private start(slot: 'room' | 'part', kind: Loop, level: number): void {
    const current = this.playing.get(slot);
    if (current?.kind === kind) return;
    this.end(slot, 0.15);
    const ctx = this.ensure();
    let buf = this.buffers.get(kind);
    if (!buf) { buf = makeLoop(ctx, kind); this.buffers.set(kind, buf); }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(level, now + RISE_S);
    src.connect(gain).connect(this.master!);
    src.start();
    this.playing.set(slot, { src, gain, kind });
  }

  private end(slot: 'room' | 'part', fadeS: number): void {
    const p = this.playing.get(slot);
    if (!p || !this.ctx) return;
    this.playing.delete(slot);
    const now = this.ctx.currentTime;
    p.gain.gain.cancelScheduledValues(now);
    p.gain.gain.setValueAtTime(p.gain.gain.value, now);
    p.gain.gain.linearRampToValueAtTime(0, now + fadeS);
    p.src.stop(now + fadeS + 0.02);
  }

  /** The soft room pulse that runs through the whole session. */
  room(): void { this.start('room', 'room', 0.5); }
  /** The sound of one part, or the tapping before it. Replaces whatever part sound is playing. */
  part(kind: PartSound | 'tapping'): void { this.start('part', kind, PART_GAIN[kind]); }
  /** Quiet the part sound, for example while the scan is waiting. */
  quietPart(): void { this.end('part', 0.2); }

  /** Sound preview: play one part sound for a few seconds. */
  sample(kind: PartSound): void {
    this.part(kind);
  }

  /** Stop at once: every sound to silence now (spec: Stop ends sound within 100 ms). */
  stopAll(): void {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(0, now);
    for (const slot of [...this.playing.keys()]) {
      const p = this.playing.get(slot)!;
      try { p.src.stop(); } catch { /* already stopped */ }
      this.playing.delete(slot);
    }
    // Restore the level for next time; nothing is playing now.
    this.master.gain.setValueAtTime(this.level(), now + 0.05);
  }
}
