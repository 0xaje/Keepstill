import { MODE_GAIN, PART_GAIN, RISE_S, audioOutput } from './soundLevels.ts';
import { type PartSound } from '../core/session/rehearsal.ts';
import { makeLoop } from './soundLoop.ts';

export type SoundMode = 'full' | 'soft' | 'silent';

export type Loop = 'room' | 'tapping' | PartSound;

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
    const { ctx, master } = audioOutput(this.level());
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

  sample(kind: PartSound): void { this.part(kind); }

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
