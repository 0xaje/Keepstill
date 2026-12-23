// A small promise-based wrapper around the picture worker, and drawing to a canvas.

import type { Pose } from '../core/picture/engine.ts';
import { GRID, type ObjectName } from '../core/picture/objects.ts';
import type { Moment } from '../core/picture/undo.ts';
import type { WorkerIn, WorkerOut } from './picture.worker.ts';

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

/**
 * Draw a picture in the darkroom tone. Brightness is scaled to the still picture of the same
 * object, so every picture of it shares one brightness and movement is never brightened away.
 */
export function drawPicture(canvas: HTMLCanvasElement | null, data: Float32Array | null, scale: number): void {
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return;
  if (!data) { ctx.clearRect(0, 0, canvas.width, canvas.height); return; }
  const img = ctx.createImageData(GRID, GRID);
  for (let i = 0; i < GRID * GRID; i++) {
    // Gentle curve so faint ghosts stay visible.
    const v = Math.min(1, Math.sqrt((data[i] ?? 0) / scale));
    img.data[4 * i] = 241 * v;
    img.data[4 * i + 1] = 232 * v;
    img.data[4 * i + 2] = 216 * v;
    img.data[4 * i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Save picture (spec feature 18): the picture with a "practice picture" label burned in, as PNG bytes.
 * The label always says it is a SIMULATED practice picture, never a medical image.
 */
export async function picturePng(data: Float32Array, scale: number, lines: string[]): Promise<Uint8Array> {
  const pic = document.createElement('canvas');
  pic.width = GRID; pic.height = GRID;
  drawPicture(pic, data, scale);
  const size = 768, pad = 32, foot = 28 * (lines.length + 1);
  const c = document.createElement('canvas');
  c.width = size + pad * 2; c.height = size + pad * 2 + foot;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#15110E'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(pic, pad, pad, size, size);
  ctx.fillStyle = '#F0A83C'; ctx.fillRect(pad, pad + size + 12, size, 2);
  ctx.font = '20px "Segoe UI", system-ui, sans-serif';
  lines.forEach((l, i) => { ctx.fillStyle = i === 0 ? '#F1E8D8' : '#B9AC99'; ctx.fillText(l, pad, pad + size + 44 + i * 28); });
  const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}
