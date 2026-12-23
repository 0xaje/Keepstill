// The no-camera demo (spec feature 15): a labelled SIMULATED head rehearsal.
// No camera, no Presage, no credits. The movement is made up here, in code, and every screen that
// shows it says so. It runs through the same picture engine, results and undo as a real rehearsal.

import { lineSeconds } from '../core/picture/engine.ts';
import { DEMO_LIMITS, DEMO_SECONDS, demoPoses } from '../core/session/demo.ts';
import { GRID, type ObjectName } from '../core/picture/objects.ts';
import type { SensingEvent } from '../shared/messages.ts';
import type { Pictures } from './pictures.ts';
import type { PartResult, SessionRun, Snapshot, Stage } from './rehearsal.ts';
import type { ScannerSound } from './sound.ts';
import type { Voice } from './voice.ts';

const WARNING_MS = 3000;

export class DemoRun implements SessionRun {
  readonly kind = 'head' as const;
  readonly demo = true;
  readonly results: PartResult[] = [];
  readonly limits = DEMO_LIMITS;
  readonly partSeconds = DEMO_SECONDS;
  private stage: Stage = 'warning';
  private readonly poses = demoPoses();
  private current: PartResult | null = null;
  private start = 0;
  private tickId: number | null = null;
  private lastCue = '';

  constructor(
    readonly object: ObjectName,
    private readonly io: { pictures: Pictures; sound: ScannerSound; voice: Voice; onFinished: () => void },
  ) {}

  get partsDone(): number { return this.results.length; }

  event(_e: SensingEvent): void {}
  positioned(): void {}
  continueNow(): void {}

  position(): void {
    this.stage = 'warning';
    this.start = performance.now();
    const ls = lineSeconds(DEMO_SECONDS);
    this.current = { poses: [], lineSeconds: ls, waitingMs: 0, scanningMs: 0, waits: [], breath: [], talk: [] };
    this.io.pictures.startLive(this.object);
    this.io.sound.room();
    this.io.sound.part('tapping');
    this.io.voice.say('This is a demo. The movement is made up by the app, not read from you.');
    if (this.tickId === null) this.tickId = window.setInterval(() => this.tick(), 20);
  }

  private tick(): void {
    const now = performance.now();
    if (this.stage === 'warning') {
      if (now - this.start >= WARNING_MS) {
        this.stage = 'scanning';
        this.start = now;
        this.io.sound.part('knock');
      }
      return;
    }
    if (this.stage !== 'scanning' || !this.current) return;
    const rec = this.current;
    const due = Math.min(GRID, Math.floor((now - this.start) / (rec.lineSeconds * 1000)));
    while (rec.poses.length < due) {
      const p = this.poses[rec.poses.length]!;
      rec.poses.push(p);
      rec.breath!.push(Number.NaN);
      rec.talk!.push(false);
      this.io.pictures.line(p);
    }
    rec.scanningMs = now - this.start;
    const cue = rec.poses.length >= GRID / 2 ? 'Halfway.' : '';
    if (cue && cue !== this.lastCue) { this.lastCue = cue; this.io.voice.say(cue); }
    if (rec.poses.length >= GRID) {
      rec.scanningMs = DEMO_SECONDS * 1000;
      this.results.push(rec);
      this.current = null;
      this.finish();
    }
  }

  finish(): void {
    this.halt();
    this.io.sound.stopAll();
    this.stage = 'finished';
    this.io.onFinished();
  }

  stop(): void {
    this.halt();
    this.io.sound.stopAll();
    this.io.voice.stop();
    this.io.pictures.stop();
    this.current = null;
    this.stage = 'stopped';
  }

  private halt(): void {
    if (this.tickId !== null) window.clearInterval(this.tickId);
    this.tickId = null;
  }

  snapshot(): Snapshot {
    const now = performance.now();
    const done = this.current?.poses.length ?? (this.results.length ? GRID : 0);
    const leftMs = this.stage === 'scanning' ? Math.max(0, DEMO_SECONDS * 1000 - (now - this.start)) : DEMO_SECONDS * 1000;
    return {
      stage: this.stage,
      status: { state: 'seeing', running: true, words: 'Demo: SIMULATED movement.' },
      instruction: 'Demo: SIMULATED movement.',
      steady: true,
      positionMs: 0,
      settleLeftMs: 0,
      partIndex: 0,
      parts: 1,
      progress: done / GRID,
      partLeftMs: leftMs,
      betweenLeftMs: 0,
      lost: false,
      chest: [],
      demo: true,
    };
  }
}
