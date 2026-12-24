import { ChestMotion } from '../core/breathing/motion.ts';
import { ScanTimer } from '../core/session/scan.ts';
import { StatusTracker } from '../core/session/status.ts';
import { Pictures } from './pictures.ts';
import { type ScanKind, type Phase, type LiveView } from './liveSession.ts';

export class LiveState {
  readonly status = new StatusTracker();
  readonly chestMotion = new ChestMotion();
  timer: ScanTimer | null = null;
  readonly pictures = new Pictures();
  phase: Phase = 'idle';
  kind: ScanKind = 'head';
  head: LiveView['head'] = null;
  rate: number | null = null;
  readonly chest: number[] = [];
  lastTick = 0;
  tickTimer: number | null = null;

  constructor(
    readonly onPicture: (data: Float32Array, scale: number, lines: number) => void,
    readonly onRebase: () => void,
  ) {}

  scale = 1;
}
