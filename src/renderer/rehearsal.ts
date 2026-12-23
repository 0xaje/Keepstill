// Runs one head rehearsal: position check, settling, each part, the pauses between them,
// waiting when the camera cannot see, and Stop. The session controller of spec section 8, part 3.

import { lineSeconds, type Pose } from '../core/picture/engine.ts';
import type { ObjectName } from '../core/picture/objects.ts';
import {
  BETWEEN_MS, cueWords, PartCues, SETTLE_MS, soundForPart, stillLimits, WARNING_MS,
  type PartRecord, type RehearsalPlan, type StillLimits,
} from '../core/session/rehearsal.ts';
import { ScanTimer } from '../core/session/scan.ts';
import { StatusTracker, type SignalStatus } from '../core/session/status.ts';
import type { SensingEvent } from '../shared/messages.ts';
import type { Pictures } from './pictures.ts';
import { pauseScale } from './prefs.ts';
import type { ScannerSound } from './sound.ts';
import type { Voice } from './voice.ts';

export type Stage = 'position' | 'settle' | 'warning' | 'scanning' | 'between' | 'finished' | 'stopped';

/** A pause in one part: where in the part it happened and how long it lasted. */
export interface WaitSpan { atLine: number; ms: number }
export interface PartResult extends PartRecord {
  waits: WaitSpan[];
  /** Body scans: holds where the camera could not follow the chest. */
  notSeenHolds?: number;
  /** Head scans: the chest trace value at each line (NaN when none), for the timeline only. */
  breath?: number[];
  /** Head scans: true where Presage saw talking at that line. Timeline only; never changes the picture. */
  talk?: boolean[];
}

/**
 * A line is flagged when Presage's latest talking sample said talking, within this time. (Was 1500 ms:
 * short bursts Presage reports while people are silent were stretched and joined into a whole scan
 * of "talking", seen live 22 Dec.)
 */
const TALK_FRESH_MS = 300;

/** What the body view needs during a hold cycle. */
export interface BodyView {
  phase: 'commands' | 'hold' | 'release' | 'rest';
  /** The command or instruction to show in large type. */
  words: string;
  holdIndex: number;
  holds: number;
  /** Time left in this hold or rest, ms. */
  leftMs: number;
}

/** What the app drives: a head rehearsal or a body rehearsal. */
export interface SessionRun {
  readonly kind: 'head' | 'body';
  readonly object: ObjectName;
  readonly results: PartResult[];
  readonly partsDone: number;
  event(e: SensingEvent): void;
  position(): void;
  positioned(): void;
  continueNow(): void;
  finish(): void;
  stop(): void;
  snapshot(): Snapshot;
}

export interface Snapshot {
  stage: Stage;
  status: SignalStatus;
  /** Position screen: the one instruction to show. */
  instruction: string;
  /** Position screen: true once the person has been steady long enough. */
  steady: boolean;
  /** Position screen: time on this screen, ms (help appears after 60 s). */
  positionMs: number;
  settleLeftMs: number;
  partIndex: number;
  parts: number;
  progress: number;
  partLeftMs: number;
  betweenLeftMs: number;
  /** Over 20 s without the camera seeing: offer to finish. */
  lost: boolean;
  chest: number[];
  /** Body scans only. */
  body?: BodyView;
  /** Body scans: settling has gone on a long time without a readable breath. */
  chestUnreadable?: boolean;
  /** The no-camera demo: SIMULATED movement. */
  demo?: boolean;
}

const STEADY_MS = 3000;
const CHEST_POINTS = 300;

export class Rehearsal implements SessionRun {
  readonly kind = 'head' as const;
  readonly results: PartResult[] = [];
  limits: StillLimits | null = null;
  private stage: Stage = 'position';
  private readonly status = new StatusTracker();
  private settleDoneMs = 0;
  private settleSamples: { t: number; dxMm: number; dyMm: number; tiltDeg: number }[] = [];
  private steadyMs = 0;
  private positionStart = 0;
  private lastInstruction = '';
  private instructionSince = 0;
  private spokenInstruction = '';
  private partIndex = 0;
  private warningStart = 0;
  private timer: ScanTimer | null = null;
  private cues: PartCues | null = null;
  private current: PartResult | null = null;
  private openWait: WaitSpan | null = null;
  private betweenLeftMs = 0;
  private soundQuiet = false;
  private readonly chest: number[] = [];
  private lastChest = Number.NaN;
  private lastChestAt = -Infinity;
  private lastTalkAt = -Infinity;
  private lastQuietAt = -Infinity;
  private tickId: number | null = null;
  private lastTick = 0;

  constructor(
    readonly plan: RehearsalPlan,
    readonly object: ObjectName,
    private readonly io: {
      pictures: Pictures;
      sound: ScannerSound;
      voice: Voice;
      rebase: () => void;
      onChange: () => void;
      onFinished: () => void;
    },
  ) {}

  get partsDone(): number { return this.results.length; }

  // ---------- signals -------------------------------------------------------------------

  event(e: SensingEvent): void {
    const now = performance.now();
    switch (e.k) {
      case 'quality':
        this.status.quality(e.code);
        break;
      case 'referencing':
        // Face points are arriving; only the position check counts that as seeing.
        if (this.stage === 'position') this.status.data(now);
        break;
      case 'pose':
        this.status.data(now);
        if (this.stage === 'settle' && this.status.at(now).running) {
          this.settleSamples.push({ t: e.t, dxMm: e.dxMm, dyMm: e.dyMm, tiltDeg: e.tiltDeg });
        }
        if (this.stage === 'scanning') this.timer?.sample({ dxMm: e.dxMm, dyMm: e.dyMm, tiltDeg: e.tiltDeg, stretch: 0 } satisfies Pose);
        break;
      case 'chest':
        if (Number.isFinite(e.v)) {
          this.chest.push(e.v);
          if (this.chest.length > CHEST_POINTS) this.chest.splice(0, this.chest.length - CHEST_POINTS);
          this.lastChest = e.v;
          this.lastChestAt = now;
        }
        break;
      case 'talking':
        if (e.detected) this.lastTalkAt = now;
        else this.lastQuietAt = now;
        break;
      default:
        break;
    }
  }

  // ---------- steps ---------------------------------------------------------------------

  /** Begin (or come back to) the position check. The camera must already be on. */
  position(): void {
    this.halt();
    this.stage = 'position';
    this.status.reset();
    this.steadyMs = 0;
    this.positionStart = performance.now();
    this.spokenInstruction = '';
    this.io.voice.say('Sit back, with your head supported if you can. You can stop at any time with the space bar.');
    this.run();
  }

  /** The person is in place. Settle first, unless settling already finished in this rehearsal. */
  positioned(): void {
    if (this.limits) this.startPart(this.results.length);
    else this.settle();
  }

  private settle(): void {
    this.stage = 'settle';
    this.settleDoneMs = 0;
    this.settleSamples = [];
    this.status.reset();
    this.io.rebase();
    this.io.sound.room();
    this.io.voice.say("Breathe normally. I'm learning how still you sit.");
  }

  private startPart(i: number): void {
    this.partIndex = i;
    this.stage = 'warning';
    this.warningStart = performance.now();
    this.status.reset();
    // A new head reference for each picture (spec section 10), gathered during the warning.
    this.io.rebase();
    this.timer = new ScanTimer(lineSeconds(this.plan.partSeconds) * 1000);
    this.cues = new PartCues();
    this.current = { poses: [], lineSeconds: lineSeconds(this.plan.partSeconds), waitingMs: 0, scanningMs: 0, waits: [], breath: [], talk: [] };
    this.openWait = null;
    this.soundQuiet = false;
    this.io.pictures.startLive(this.object);
    this.io.sound.room();
    this.io.sound.part('tapping');
    this.speakCues(this.cues.update('warning', 0, 'seeing'));
  }

  /** Between pictures: go on without waiting for the countdown. */
  continueNow(): void {
    if (this.stage === 'between') this.startPart(this.results.length);
  }

  /** End the rehearsal here and show the pictures finished so far. */
  finish(): void {
    this.halt();
    this.stage = 'finished';
    this.io.sound.stopAll();
    this.io.onChange();
    this.io.onFinished();
  }

  /**
   * Stop at once from any step: sound, voice, the picture and the clock. Finished pictures are kept.
   * The part in progress is dropped; Continue starts it again.
   */
  stop(): void {
    this.halt();
    this.io.sound.stopAll();
    this.io.voice.stop();
    this.io.pictures.stop();
    this.timer = null;
    this.current = null;
    this.stage = 'stopped';
    this.io.onChange();
  }

  private run(): void {
    if (this.tickId !== null) return;
    this.lastTick = performance.now();
    this.tickId = window.setInterval(() => this.tick(), 20);
  }

  private halt(): void {
    if (this.tickId !== null) window.clearInterval(this.tickId);
    this.tickId = null;
  }

  private speakCues(cues: ReturnType<PartCues['update']>): void {
    for (const c of cues) this.io.voice.say(cueWords(c, this.plan.partSeconds));
  }

  // ---------- the clock -----------------------------------------------------------------

  private tick(): void {
    const now = performance.now();
    const dt = Math.min(200, now - this.lastTick);
    this.lastTick = now;
    const s = this.status.at(now);
    switch (this.stage) {
      case 'position': {
        this.steadyMs = s.running ? this.steadyMs + dt : 0;
        const words = this.instruction(s);
        if (words !== this.lastInstruction) { this.lastInstruction = words; this.instructionSince = now; }
        // Speak an instruction once it has held for 1.5 s, so the voice does not chatter.
        if (now - this.instructionSince > 1500 && words !== this.spokenInstruction && now - this.positionStart > 6000) {
          this.spokenInstruction = words;
          this.io.voice.say(words);
        }
        break;
      }
      case 'settle': {
        // Settling counts only clear camera time, so it extends by itself when unclear.
        if (s.running) this.settleDoneMs += dt;
        if (this.settleDoneMs >= SETTLE_MS) {
          this.limits = stillLimits(this.settleSamples);
          this.startPart(0);
        }
        break;
      }
      case 'warning': {
        if (now - this.warningStart >= WARNING_MS) {
          this.stage = 'scanning';
          this.io.sound.part(soundForPart(this.partIndex));
          this.speakCues(this.cues!.update('scanning', 0, s.state));
        }
        break;
      }
      case 'scanning':
        this.scanTick(dt, s);
        break;
      case 'between': {
        this.betweenLeftMs -= dt;
        if (this.betweenLeftMs <= 0) this.startPart(this.results.length);
        break;
      }
      default:
        break;
    }
    this.io.onChange();
  }

  private scanTick(dt: number, s: SignalStatus): void {
    const timer = this.timer!;
    const rec = this.current!;
    this.speakCues(this.cues!.update('scanning', timer.progress, s.state));
    const away = s.state === 'waiting' || s.state === 'lost';
    if (s.running) rec.scanningMs += dt;
    if (away) {
      rec.waitingMs += dt;
      if (!this.openWait) { this.openWait = { atLine: timer.linesDone, ms: 0 }; rec.waits.push(this.openWait); }
      this.openWait.ms += dt;
      // Waiting stops the noise and the picture (spec section 10).
      if (!this.soundQuiet) { this.soundQuiet = true; this.io.sound.quietPart(); }
    } else {
      this.openWait = null;
      if (this.soundQuiet && s.running) { this.soundQuiet = false; this.io.sound.part(soundForPart(this.partIndex)); }
    }
    const now = performance.now();
    for (const pose of timer.advance(dt, s.running)) {
      rec.poses.push(pose);
      rec.breath!.push(now - this.lastChestAt < 1000 ? this.lastChest : Number.NaN);
      rec.talk!.push(this.lastTalkAt > this.lastQuietAt && now - this.lastTalkAt < TALK_FRESH_MS);
      this.io.pictures.line(pose);
    }
    if (timer.complete) {
      this.results.push(rec);
      this.current = null;
      this.timer = null;
      this.io.sound.quietPart();
      if (this.results.length >= this.plan.parts) {
        this.finish();
      } else {
        this.stage = 'between';
        this.betweenLeftMs = BETWEEN_MS * pauseScale();
        this.io.voice.say('That part is finished. Move if you need to.');
      }
    }
  }

  private instruction(s: SignalStatus): string {
    if (s.running) return 'Seeing you. Stay like this.';
    return s.words === 'Seeing you.' ? 'One moment.' : s.words;
  }

  snapshot(): Snapshot {
    const now = performance.now();
    const s = this.status.at(now);
    const timer = this.timer;
    return {
      stage: this.stage,
      status: s,
      instruction: this.instruction(s),
      steady: this.steadyMs >= STEADY_MS,
      positionMs: now - this.positionStart,
      settleLeftMs: Math.max(0, SETTLE_MS - this.settleDoneMs),
      partIndex: this.partIndex,
      parts: this.plan.parts,
      progress: this.stage === 'scanning' || this.stage === 'warning' ? timer?.progress ?? 0 : 0,
      partLeftMs: timer ? (timer.totalLines - timer.linesDone) * timer.lineMs : 0,
      betweenLeftMs: Math.max(0, this.betweenLeftMs),
      lost: this.stage === 'scanning' && s.state === 'lost',
      chest: [...this.chest],
    };
  }
}
