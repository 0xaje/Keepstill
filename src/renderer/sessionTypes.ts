import { type ObjectName } from '../core/picture/objects.ts';
import { type PartRecord } from '../core/session/rehearsal.ts';
import { type SignalStatus } from '../core/session/status.ts';
import { type SensingEvent } from '../shared/messages.ts';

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
