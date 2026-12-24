import { ChestMotion } from '../core/breathing/motion.ts';
import { type ObjectName } from '../core/picture/objects.ts';
import { collectSeconds, linesPerHold, type BodyPlan, type ChestSample, type HoldPattern, type HoldSeconds } from '../core/session/body.ts';
import { StatusTracker } from '../core/session/status.ts';
import { type Pictures } from './pictures.ts';
import { type BodyView, type PartResult, type Stage } from './rehearsal.ts';
import { type ScannerSound } from './sound.ts';
import { type Voice } from './voice.ts';

/** Chest samples arrive in bursts, so "fresh" is looser than for face points. Starting values. */
export const CHEST_STATUS = { freshMs: 1500, gapMs: 2500, lostMs: 20_000 };
export class BodyState {
  readonly kind = 'body' as const;
  readonly results: PartResult[] = [];
  stage: Stage = 'position';
  readonly face = new StatusTracker();
  readonly chestStatus = new StatusTracker(CHEST_STATUS);
  readonly motion = new ChestMotion();
  readonly buffer: ChestSample[] = [];
  readonly chest: number[] = [];
  steadyMs = 0;
  positionStart = 0;
  lastChestAt = -Infinity;
  settleDoneMs = 0;
  settleStart = 0;
  partIndex = 0;
  current: PartResult | null = null;
  holdIndex = 0;
  holdsUsed = 0;
  phase: BodyView['phase'] = 'commands';
  phaseStart = 0;
  commandStep = 0;
  holdStartWall = 0;
  holdEndWall = 0;
  words = '';
  betweenLeftMs = 0;
  tickId: number | null = null;
  waitingNow = false;
  /** The person was not seen at some point during this hold, so it is not used. */
  awayInHold = false;
  lastTick = 0;
  readonly perHold: number;
  readonly lineSecondsValue: number;

  constructor(
    readonly plan: BodyPlan,
    readonly holdSeconds: HoldSeconds,
    readonly pattern: HoldPattern,
    readonly object: ObjectName,
    readonly io: {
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
}
