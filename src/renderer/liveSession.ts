import { type Pose } from '../core/picture/engine.ts';
import { type ObjectName } from '../core/picture/objects.ts';
import { type SignalStatus } from '../core/session/status.ts';
import { type SensingEvent } from '../shared/messages.ts';
import { event } from './testSignals.ts';
import { begin, stop, view } from './testScan.ts';
import { LiveState } from './LiveState.ts';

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

export type { Pose };
export class LiveSession {
  private readonly state: LiveState;
  constructor(onPicture: (data: Float32Array, scale: number, lines: number) => void, onRebase: () => void) {
    this.state = new LiveState(onPicture, onRebase);
  }
  reset(): void {
    this.state.status.reset();
    this.state.phase = 'idle';
  }
  event(e: SensingEvent): void { return event(this.state, e); }
  begin(kind: ScanKind, object: ObjectName, scanSeconds: number): void { return begin(this.state, kind, object, scanSeconds); }
  stop(): void { return stop(this.state); }
  view(): LiveView { return view(this.state); }
}
