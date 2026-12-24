import { type ObjectName } from '../core/picture/objects.ts';
import { PartCues, type RehearsalPlan, type StillLimits } from '../core/session/rehearsal.ts';
import { ScanTimer } from '../core/session/scan.ts';
import { StatusTracker } from '../core/session/status.ts';
import { type Pictures } from './pictures.ts';
import { type ScannerSound } from './sound.ts';
import { type Voice } from './voice.ts';
import { type Stage, type WaitSpan, type PartResult } from './sessionTypes.ts';

export class HeadState {
  readonly kind = 'head' as const;
  readonly results: PartResult[] = [];
  limits: StillLimits | null = null;
  stage: Stage = 'position';
  readonly status = new StatusTracker();
  settleDoneMs = 0;
  settleSamples: { t: number; dxMm: number; dyMm: number; tiltDeg: number }[] = [];
  steadyMs = 0;
  positionStart = 0;
  lastInstruction = '';
  instructionSince = 0;
  spokenInstruction = '';
  partIndex = 0;
  warningStart = 0;
  timer: ScanTimer | null = null;
  cues: PartCues | null = null;
  current: PartResult | null = null;
  openWait: WaitSpan | null = null;
  betweenLeftMs = 0;
  soundQuiet = false;
  readonly chest: number[] = [];
  lastChest = Number.NaN;
  lastChestAt = -Infinity;
  lastTalkAt = -Infinity;
  lastQuietAt = -Infinity;
  tickId: number | null = null;
  lastTick = 0;

  constructor(
    readonly plan: RehearsalPlan,
    readonly object: ObjectName,
    readonly io: {
      pictures: Pictures;
      sound: ScannerSound;
      voice: Voice;
      rebase: () => void;
      onChange: () => void;
      onFinished: () => void;
    },
  ) {}

  get partsDone(): number { return this.results.length; }
}
