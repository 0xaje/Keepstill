import { lineSeconds } from '../core/picture/engine.ts';
import { DEMO_LIMITS, DEMO_SECONDS, demoPoses } from '../core/session/demo.ts';
import { GRID, type ObjectName } from '../core/picture/objects.ts';
import { type SensingEvent } from '../shared/messages.ts';
import { type Pictures } from './pictures.ts';
import { type PartResult, type SessionRun, type Snapshot, type Stage } from './rehearsal.ts';
import { type ScannerSound } from './sound.ts';
import { type Voice } from './voice.ts';
import { advanceDemo } from './advanceDemo.ts';

export const WARNING_MS = 3000;

export class DemoRun implements SessionRun {
  readonly kind = 'head' as const;
  readonly demo = true;
  readonly results: PartResult[] = [];
  readonly limits = DEMO_LIMITS;
  readonly partSeconds = DEMO_SECONDS;
  stage: Stage = 'warning';
  readonly poses = demoPoses();
  current: PartResult | null = null;
  start = 0;
  tickId: number | null = null;
  lastCue = '';

  constructor(
    readonly object: ObjectName,
    readonly io: { pictures: Pictures; sound: ScannerSound; voice: Voice; onFinished: () => void },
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
    if (this.tickId === null) this.tickId = window.setInterval(() => advanceDemo(this), 20);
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

  halt(): void {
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
