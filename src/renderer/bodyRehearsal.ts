import { type ObjectName } from '../core/picture/objects.ts';
import { MAX_HOLDS, type BodyPlan, type HoldPattern, type HoldSeconds } from '../core/session/body.ts';
import { type SensingEvent } from '../shared/messages.ts';
import { type Pictures } from './pictures.ts';
import { type SessionRun, type Snapshot } from './rehearsal.ts';
import { type ScannerSound } from './sound.ts';
import { type Voice } from './voice.ts';
import { finish, stop } from './bodyClock.ts';
import { event } from './bodySignals.ts';
import { BodyState } from './BodyState.ts';
import { snapshot } from './bodySnapshot.ts';
import { position, positioned, continueNow } from './bodyParts.ts';

export class BodyRehearsal implements SessionRun {
  private readonly state: BodyState;
  constructor(plan: BodyPlan, holdSeconds: HoldSeconds, pattern: HoldPattern, object: ObjectName, io: {
      pictures: Pictures;
      sound: ScannerSound;
      voice: Voice;
      onFinished: () => void;
    }) {
    this.state = new BodyState(plan, holdSeconds, pattern, object, io);
  }
  event(e: SensingEvent): void { return event(this.state, e); }
  position(): void { return position(this.state); }
  positioned(): void { return positioned(this.state); }
  continueNow(): void { return continueNow(this.state); }
  finish(): void { return finish(this.state); }
  stop(): void { return stop(this.state); }
  snapshot(): Snapshot { return snapshot(this.state); }
  get limitReached() { return this.state.holdsUsed >= MAX_HOLDS && this.results.length < this.plan.parts; }
  get kind() { return this.state.kind; }
  get results() { return this.state.results; }
  get plan() { return this.state.plan; }
  get object() { return this.state.object; }
  get partsDone() { return this.state.partsDone; }
  get pattern() { return this.state.pattern; }
  get holdSeconds() { return this.state.holdSeconds; }
  get normalHeight() { return this.state.normalHeight; }
}
