import { type Pose } from '../core/picture/engine.ts';
import { GRID, type ObjectName } from '../core/picture/objects.ts';
import { type Moment } from '../core/picture/undo.ts';
import { type WorkerIn, type WorkerOut } from './picture.worker.ts';

export * from './drawPicture.ts';

export class Pictures {
  private worker: Worker | null = null;
  private nextId = 1;
  private waiting = new Map<number, (m: WorkerOut) => void>();
  private scales = new Map<ObjectName, number>();
  /** Called with each new live picture. */
  onLive: ((data: Float32Array, lines: number) => void) | null = null;

  private get w(): Worker {
    if (!this.worker) {
      const w = new Worker(new URL('./picture.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<WorkerOut>) => {
        const m = e.data;
        if (m.k === 'picture') { this.onLive?.(m.data, m.lines); return; }
        const done = this.waiting.get(m.id);
        if (done) { this.waiting.delete(m.id); done(m); }
      };
      this.worker = w;
    }
    return this.worker;
  }

  private ask<T>(msg: WorkerIn & { id: number }, pick: (m: WorkerOut) => T): Promise<T> {
    return new Promise((resolve) => {
      this.waiting.set(msg.id, (m) => resolve(pick(m)));
      this.w.postMessage(msg);
    });
  }

  startLive(object: ObjectName): void { this.w.postMessage({ k: 'start', object } satisfies WorkerIn); }
  line(pose: Pose): void { this.w.postMessage({ k: 'line', pose } satisfies WorkerIn); }

  build(object: ObjectName, poses: Pose[]): Promise<Float32Array> {
    return this.ask({ k: 'build', id: this.nextId++, object, poses }, (m) => (m.k === 'built' ? m.data : new Float32Array(GRID * GRID)));
  }

  rank(object: ObjectName, poses: Pose[], moments: Moment[]): Promise<number[]> {
    return this.ask({ k: 'rank', id: this.nextId++, object, poses, moments }, (m) => (m.k === 'ranked' ? m.effects : []));
  }

  async scale(object: ObjectName): Promise<number> {
    const known = this.scales.get(object);
    if (known !== undefined) return known;
    const s = await this.ask({ k: 'scale', id: this.nextId++, object }, (m) => (m.k === 'scale' ? m.scale : 1));
    this.scales.set(object, s);
    return s;
  }

  /** End all picture work at once. A new worker starts on the next request. */
  stop(): void {
    this.worker?.terminate();
    this.worker = null;
    this.waiting.clear();
  }
}
