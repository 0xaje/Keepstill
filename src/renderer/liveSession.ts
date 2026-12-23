// Joins live signals to the picture: the session controller for stage 2 (spec section 8, part 3).
// Head pictures move with the head pose. Body pictures move with the real chest trace
// (decision 22 Dec 2026). There is no breath-hold verdict anywhere.

import { ChestMotion } from '../core/breathing/motion.ts';
import { lineSeconds, type Pose } from '../core/picture/engine.ts';
import type { ObjectName } from '../core/picture/objects.ts';
import { ScanTimer } from '../core/session/scan.ts';
import { StatusTracker, type SignalStatus } from '../core/session/status.ts';
import type { SensingEvent } from '../shared/messages.ts';
import { Pictures } from './pictures.ts';

export type ScanKind = 'head' | 'body';
export type Phase = 'idle' | 'referencing' | 'learning' | 'scanning' | 'done' | 'stopped';

export interface LiveView {
  phase: Phase;
  status: SignalStatus;
  progress: number;
  linesDone: number;
  /** Latest head pose, for the numbers on screen. */
  head: { dxMm: number; dyMm: number; tiltDeg: number; inMm: boolean } | null;
  /** Breathing rate, only when Presage marks it reliable. */
  ratePerMin: number | null;
  /** Recent chest trace for the breathing line, oldest first. */
  chest: number[];
}

const CHEST_POINTS = 300; // about 10 s at 30 samples a second

export class LiveSession {
  private readonly status = new StatusTracker();
  private readonly chestMotion = new ChestMotion();
  private timer: ScanTimer | null = null;
  private readonly pictures = new Pictures();
  private phase: Phase = 'idle';
  private kind: ScanKind = 'head';
  private head: LiveView['head'] = null;
  private rate: number | null = null;
  private readonly chest: number[] = [];
  private lastTick = 0;
  private tickTimer: number | null = null;

  constructor(
    private readonly onPicture: (data: Float32Array, scale: number, lines: number) => void,
    private readonly onRebase: () => void,
  ) {}

  private scale = 1;

  /** Feed every event from the sensing process. */
  event(e: SensingEvent): void {
    const now = performance.now();
    switch (e.k) {
      case 'quality':
        this.status.quality(e.code);
        break;
      case 'referencing':
        if (this.kind === 'head' && this.phase === 'scanning') this.phase = 'referencing';
        break;
      case 'pose':
        this.head = { dxMm: e.dxMm, dyMm: e.dyMm, tiltDeg: e.tiltDeg, inMm: e.inMm };
        if (this.kind === 'head') {
          if (this.phase === 'referencing') this.phase = 'scanning';
          this.status.data(now);
          this.timer?.sample({ dxMm: e.dxMm, dyMm: e.dyMm, tiltDeg: e.tiltDeg, stretch: 0 });
        }
        break;
      case 'chest': {
        if (!Number.isFinite(e.v)) break;
        this.chest.push(e.v);
        if (this.chest.length > CHEST_POINTS) this.chest.splice(0, this.chest.length - CHEST_POINTS);
        this.chestMotion.push({ t: e.t, v: e.v, stable: e.stable });
        if (this.kind === 'body') {
          const cp = this.chestMotion.current();
          if (cp) {
            if (this.phase === 'learning') this.phase = 'scanning';
            this.status.data(now);
            this.timer?.sample({ dxMm: 0, dyMm: cp.dyMm, tiltDeg: 0, stretch: cp.stretch });
          }
        }
        break;
      }
      case 'rate':
        this.rate = e.stable && Number.isFinite(e.perMin) ? e.perMin : null;
        break;
      default:
        break;
    }
  }

  /** Start one picture. */
  begin(kind: ScanKind, object: ObjectName, scanSeconds: number): void {
    this.end();
    this.kind = kind;
    this.status.reset();
    this.timer = new ScanTimer(lineSeconds(scanSeconds) * 1000);
    this.pictures.onLive = (data, lines) => this.onPicture(data, this.scale, lines);
    void this.pictures.scale(object).then((s) => { this.scale = s; });
    this.pictures.startLive(object);
    if (kind === 'head') {
      this.phase = 'referencing';
      this.onRebase();
    } else {
      this.phase = this.chestMotion.normalHeight === null ? 'learning' : 'scanning';
    }
    this.lastTick = performance.now();
    this.tickTimer = window.setInterval(() => this.tick(), 20);
  }

  /** Stop at once: no more lines, no more picture work. The picture so far stays on screen. */
  stop(): void {
    this.end();
    this.phase = 'stopped';
    // No stale numbers once the camera is off.
    this.head = null;
    this.rate = null;
    this.chest.length = 0;
  }

  private end(): void {
    if (this.tickTimer !== null) window.clearInterval(this.tickTimer);
    this.tickTimer = null;
    this.pictures.stop();
  }

  private tick(): void {
    const now = performance.now();
    const dt = now - this.lastTick;
    this.lastTick = now;
    if (!this.timer || this.phase !== 'scanning') return;
    const lines = this.timer.advance(dt, this.status.at(now).running);
    for (const pose of lines) this.pictures.line(pose);
    if (this.timer.complete) {
      this.phase = 'done';
      if (this.tickTimer !== null) window.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  view(): LiveView {
    const now = performance.now();
    let status = this.status.at(now);
    if (this.phase === 'referencing') status = { state: 'waiting', running: false, words: 'Hold still for a moment.' };
    if (this.phase === 'learning') status = { state: 'waiting', running: false, words: "Breathe normally. I'm learning how you breathe." };
    return {
      phase: this.phase,
      status,
      progress: this.timer?.progress ?? 0,
      linesDone: this.timer?.linesDone ?? 0,
      head: this.head,
      ratePerMin: this.rate,
      chest: [...this.chest],
    };
  }
}

/** For tests and type checks: a pose with every field. */
export type { Pose };
