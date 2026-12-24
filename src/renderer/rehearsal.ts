import { type ObjectName } from '../core/picture/objects.ts';
import { type RehearsalPlan } from '../core/session/rehearsal.ts';
import { type SensingEvent } from '../shared/messages.ts';
import { type Pictures } from './pictures.ts';
import { type ScannerSound } from './sound.ts';
import { type Voice } from './voice.ts';
import { type SessionRun, type Snapshot } from './sessionTypes.ts';
import { event } from './headSignals.ts';
import { position, positioned, continueNow } from './headParts.ts';
import { finish, stop } from './headStop.ts';
import { snapshot } from './headSnapshot.ts';
import { HeadState } from './HeadState.ts';

export * from './sessionTypes.ts';

export class Rehearsal implements SessionRun {
  private readonly state: HeadState;
  constructor(plan: RehearsalPlan, object: ObjectName, io: {
      pictures: Pictures;
      sound: ScannerSound;
      voice: Voice;
      rebase: () => void;
      onChange: () => void;
      onFinished: () => void;
    }) {
    this.state = new HeadState(plan, object, io);
  }
  event(e: SensingEvent): void { return event(this.state, e); }
  position(): void { return position(this.state); }
  positioned(): void { return positioned(this.state); }
  continueNow(): void { return continueNow(this.state); }
  finish(): void { return finish(this.state); }
  stop(): void { return stop(this.state); }
  snapshot(): Snapshot { return snapshot(this.state); }
  get kind() { return this.state.kind; }
  get results() { return this.state.results; }
  get limits() { return this.state.limits; }
  get plan() { return this.state.plan; }
  get object() { return this.state.object; }
  get partsDone() { return this.state.partsDone; }
}
