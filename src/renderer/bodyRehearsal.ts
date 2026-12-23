// Runs one body rehearsal: position check, settling (learning the normal breath), then for each
// part a cycle of breathing commands, a hold, release and rest. Lines are collected only during
// holds, from the real chest movement. There is no yes-or-no verdict (decision 22 Dec 2026).

import { ChestMotion } from '../core/breathing/motion.ts';
import { GRID, type ObjectName } from '../core/picture/objects.ts';
import {
  collectSeconds, holdCommands, holdMovement, holdWindow, linesPerHold, MAX_HOLDS, RELEASE_WORDS, REST_MS,
  TRACE_DELAY_MS, type BodyPlan, type ChestSample, type HoldPattern, type HoldSeconds,
} from '../core/session/body.ts';
import { BETWEEN_MS, SETTLE_MS, soundForPart } from '../core/session/rehearsal.ts';
import { StatusTracker, type SignalStatus } from '../core/session/status.ts';
import type { SensingEvent } from '../shared/messages.ts';
import type { Pictures } from './pictures.ts';
import { pauseScale, restScale } from './prefs.ts';
import type { BodyView, PartResult, SessionRun, Snapshot, Stage } from './rehearsal.ts';
import type { ScannerSound } from './sound.ts';
import type { Voice } from './voice.ts';

const STEADY_MS = 3000;
const CHEST_POINTS = 300;
/** Chest samples arrive in bursts, so "fresh" is looser than for face points. Starting values. */
const CHEST_STATUS = { freshMs: 1500, gapMs: 2500, lostMs: 20_000 };
/** Offer a head scan instead if no normal breath is found after this long. */
const UNREADABLE_MS = 90_000;
/** Wait after release so the delayed trace for the end of the hold has arrived. */
const RELEASE_MS = TRACE_DELAY_MS + 800;

export class BodyRehearsal implements SessionRun {
  readonly kind = 'body' as const;
  readonly results: PartResult[] = [];
  private stage: Stage = 'position';
  private readonly face = new StatusTracker();
  private readonly chestStatus = new StatusTracker(CHEST_STATUS);
  private readonly motion = new ChestMotion();
  private readonly buffer: ChestSample[] = [];
  private readonly chest: number[] = [];
  private steadyMs = 0;
  private positionStart = 0;
  private lastChestAt = -Infinity;
  private settleDoneMs = 0;
  private settleStart = 0;
  private partIndex = 0;
  private current: PartResult | null = null;
  private holdIndex = 0;
  private holdsUsed = 0;
  private phase: BodyView['phase'] = 'commands';
  private phaseStart = 0;
  private commandStep = 0;
  private holdStartWall = 0;
  private holdEndWall = 0;
  private words = '';
  private betweenLeftMs = 0;
  private tickId: number | null = null;
  private waitingNow = false;
  /** The person was not seen at some point during this hold, so it is not used. */
  private awayInHold = false;
  private lastTick = 0;
  private readonly perHold: number;
  private readonly lineSecondsValue: number;

  constructor(
    readonly plan: BodyPlan,
    readonly holdSeconds: HoldSeconds,
    readonly pattern: HoldPattern,
    readonly object: ObjectName,
    private readonly io: {
      pictures: Pictures;
      sound: ScannerSound;
      voice: Voice;
      onFinished: () => void;
    },
  ) {
    this.perHold = linesPerHold(plan);
    this.lineSecondsValue = collectSeconds(holdSeconds) / this.perHold;
  }

  get partsDone(): number { return this.results.length; }
  get normalHeight(): number | null { return this.motion.normalHeight; }

  // ---------- signals -------------------------------------------------------------------

  event(e: SensingEvent): void {
    const now = performance.now();
    switch (e.k) {
      case 'quality':
        this.face.quality(e.code);
        this.chestStatus.quality(e.code);
        break;
      case 'referencing':
      case 'pose':
        this.face.data(now);
        break;
      case 'chest':
        if (!Number.isFinite(e.v)) break;
        this.chestStatus.data(now);
        this.lastChestAt = now;
        this.motion.push({ t: e.t, v: e.v, stable: e.stable });
        this.buffer.push({ t: e.t, v: e.v });
        // Keep about 40 s: enough for any hold and its delay.
        while (this.buffer.length && this.buffer[0]!.t < e.t - 40_000) this.buffer.shift();
        this.chest.push(e.v);
        if (this.chest.length > CHEST_POINTS) this.chest.splice(0, this.chest.length - CHEST_POINTS);
        break;
      default:
        break;
    }
  }

  // ---------- steps ---------------------------------------------------------------------

  position(): void {
    this.halt();
    this.stage = 'position';
    this.face.reset();
    this.steadyMs = 0;
    this.positionStart = performance.now();
    this.io.voice.say('Sit back, with your head supported if you can. You can stop at any time with the space bar.');
    this.run();
  }

  positioned(): void {
    if (this.motion.normalHeight !== null) this.startPart(this.results.length);
    else this.settle();
  }

  private settle(): void {
    this.stage = 'settle';
    this.settleDoneMs = 0;
    this.settleStart = performance.now();
    this.chestStatus.reset();
    this.io.sound.room();
    this.io.voice.say("Breathe normally. I'm learning how you breathe.");
  }

  private startPart(i: number): void {
    this.partIndex = i;
    this.stage = 'scanning';
    this.holdIndex = 0;
    this.current = { poses: [], lineSeconds: this.lineSecondsValue, waitingMs: 0, scanningMs: 0, waits: [], notSeenHolds: 0 };
    this.io.pictures.startLive(this.object);
    this.io.sound.room();
    this.beginHold();
  }

  private beginHold(): void {
    this.phase = 'commands';
    this.commandStep = 0;
    this.phaseStart = performance.now();
    this.sayCommand();
  }

  private sayCommand(): void {
    const c = holdCommands(this.pattern)[this.commandStep]!;
    this.words = c.words;
    this.io.voice.say(c.words);
  }

  continueNow(): void {
    if (this.stage === 'between') this.startPart(this.results.length);
  }

  finish(): void {
    this.halt();
    this.stage = 'finished';
    this.io.sound.stopAll();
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

  private run(): void {
    if (this.tickId !== null) return;
    this.lastTick = performance.now();
    this.tickId = window.setInterval(() => this.tick(), 20);
  }

  private halt(): void {
    if (this.tickId !== null) window.clearInterval(this.tickId);
    this.tickId = null;
  }

  // ---------- the clock -----------------------------------------------------------------

  private tick(): void {
    const now = performance.now();
    const dt = Math.min(200, now - this.lastTick);
    this.lastTick = now;
    switch (this.stage) {
      case 'position': {
        const ok = this.face.at(now).running && now - this.lastChestAt < CHEST_STATUS.gapMs;
        this.steadyMs = ok ? this.steadyMs + dt : 0;
        break;
      }
      case 'settle': {
        if (this.chestStatus.at(now).running) this.settleDoneMs += dt;
        // Settling extends by itself until the normal breath is known.
        if (this.settleDoneMs >= SETTLE_MS && this.motion.normalHeight !== null) this.startPart(0);
        break;
      }
      case 'scanning':
        this.holdTick(now, dt);
        break;
      case 'between':
        this.betweenLeftMs -= dt;
        if (this.betweenLeftMs <= 0) this.startPart(this.results.length);
        break;
      default:
        break;
    }
  }

  private holdTick(now: number, dt: number): void {
    // Person leaves (spec section 17): between holds the scan waits. No new command is given while the
    // chest cannot be seen; after 20 s the screen offers to finish. A hold already under way runs on and
    // is done again if it was not seen.
    // Away when either the chest trace or the face points stop. The chest trace alone can come back
    // flat while nobody is there (seen live 22 Dec), and flat must never be taken as still.
    const s = this.chestStatus.at(now);
    const f = this.face.at(now);
    const away = s.state === 'waiting' || s.state === 'lost' || f.state === 'waiting' || f.state === 'lost';
    if (away && (this.phase === 'commands' || this.phase === 'rest')) {
      this.phaseStart += dt;
      if (this.current) this.current.waitingMs += dt;
      if (!this.waitingNow) {
        this.waitingNow = true;
        if (this.phase === 'commands') this.commandStep = 0;
        this.io.voice.say("I can't see you. The scan will wait.");
      }
      this.words = 'Waiting for you.';
      return;
    }
    if (away && (this.phase === 'hold' || this.phase === 'release')) this.awayInHold = true;
    if (this.waitingNow && !away) {
      this.waitingNow = false;
      this.io.voice.say('Seeing you again.');
      if (this.phase === 'commands') { this.phaseStart = now; this.sayCommand(); }
    }
    const elapsed = now - this.phaseStart;
    const commands = holdCommands(this.pattern);
    if (this.phase === 'commands') {
      const step = commands[this.commandStep]!;
      if (elapsed >= step.ms) {
        this.commandStep++;
        this.phaseStart = now;
        this.sayCommand();
        if (this.commandStep === commands.length - 1) {
          // "Now hold."
          this.phase = 'hold';
          this.holdStartWall = Date.now();
          this.awayInHold = false;
          window.keepstill.note({ k: 'now_hold', part: this.partIndex, hold: this.holdIndex, wall: this.holdStartWall });
          this.io.sound.part(soundForPart(this.partIndex));
        }
      }
      return;
    }
    if (this.phase === 'hold') {
      this.words = 'Hold.';
      if (elapsed >= this.holdSeconds * 1000) {
        this.holdEndWall = Date.now();
        this.phase = 'release';
        this.phaseStart = now;
        this.words = RELEASE_WORDS;
        this.io.sound.quietPart();
        this.io.voice.say(RELEASE_WORDS);
      }
      return;
    }
    if (this.phase === 'release') {
      if (elapsed >= RELEASE_MS) this.collectHold();
      return;
    }
    if (this.phase === 'rest') {
      this.words = 'Breathe normally.';
      if (elapsed >= REST_MS * restScale()) this.beginHold();
    }
  }

  /** Turn the finished hold's chest movement into its lines. */
  private collectHold(): void {
    const rec = this.current!;
    this.holdsUsed++;
    const { fromT, toT } = holdWindow(this.holdStartWall, this.holdEndWall);
    const normal = this.motion.normalHeight!;
    const read = holdMovement(this.buffer, fromT, toT, this.perHold, normal);
    const m = this.awayInHold ? { ...read, seen: false } : read;
    const lastChance = this.holdsUsed >= MAX_HOLDS;
    window.keepstill.note({
      k: 'hold_read', part: this.partIndex, hold: this.holdIndex, startWall: this.holdStartWall, endWall: this.holdEndWall,
      fromT, toT, seen: m.seen, samples: this.buffer.filter((x) => x.t >= fromT && x.t <= toT).length,
      maxDyMm: Math.max(0, ...m.poses.map((p) => Math.abs(p.dyMm))), normalHeight: normal,
    });
    if (!m.seen && !lastChance) {
      // Not seen is never treated as still. Do that hold again after the rest.
      this.io.voice.say("I couldn't follow your chest during that hold. We'll do it again after a rest.");
      this.restOrFinish();
      return;
    }
    if (!m.seen) rec.notSeenHolds = (rec.notSeenHolds ?? 0) + 1;
    rec.scanningMs += collectSeconds(this.holdSeconds) * 1000;
    for (const p of m.poses) {
      rec.poses.push(p);
      this.io.pictures.line(p);
    }
    this.holdIndex++;
    if (rec.poses.length >= GRID) {
      this.results.push(rec);
      this.current = null;
      if (this.results.length >= this.plan.parts) { this.finish(); return; }
      this.stage = 'between';
      this.betweenLeftMs = BETWEEN_MS * pauseScale();
      this.io.voice.say('That part is finished. Move if you need to.');
      return;
    }
    this.restOrFinish();
  }

  private restOrFinish(): void {
    if (this.holdsUsed >= MAX_HOLDS) {
      // Never more than eight holds in a session (spec section 7).
      this.io.voice.say("That's the most holds for one session.");
      this.finish();
      return;
    }
    this.phase = 'rest';
    this.phaseStart = performance.now();
  }

  // ---------- view ----------------------------------------------------------------------

  snapshot(): Snapshot {
    const now = performance.now();
    const face = this.face.at(now);
    const chest = this.chestStatus.at(now);
    const status: SignalStatus = this.stage === 'position' ? face : chest;
    const elapsed = now - this.phaseStart;
    let leftMs = 0;
    if (this.phase === 'hold') leftMs = this.holdSeconds * 1000 - elapsed;
    if (this.phase === 'rest') leftMs = REST_MS * restScale() - elapsed;
    const instruction = this.stage === 'position'
      ? (face.running && now - this.lastChestAt < CHEST_STATUS.gapMs ? 'Seeing you. Stay like this.'
        : face.running ? 'Tilt the camera so I can see your chest.'
        : face.words === 'Seeing you.' ? 'One moment.' : face.words)
      : status.words;
    return {
      stage: this.stage,
      status,
      instruction,
      steady: this.steadyMs >= STEADY_MS,
      positionMs: now - this.positionStart,
      settleLeftMs: Math.max(0, SETTLE_MS - this.settleDoneMs),
      partIndex: this.partIndex,
      parts: this.plan.parts,
      progress: (this.current?.poses.length ?? 0) / GRID,
      partLeftMs: 0,
      betweenLeftMs: Math.max(0, this.betweenLeftMs),
      lost: this.stage === 'scanning' && (chest.state === 'lost' || face.state === 'lost'),
      chest: [...this.chest],
      body: { phase: this.phase, words: this.words, holdIndex: this.holdIndex, holds: this.plan.holdsPerPart, leftMs: Math.max(0, leftMs) },
      chestUnreadable: this.stage === 'settle' && this.motion.normalHeight === null && now - this.settleStart > UNREADABLE_MS,
    };
  }
}
