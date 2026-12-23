// Picture engine in a background worker (spec section 8, part 4), so the interface stays smooth.

import { buildPicture, LineScan, SpectrumCache, stillPicture, type Pose } from '../core/picture/engine.ts';
import type { ObjectName } from '../core/picture/objects.ts';
import { pictureDifference, undoMoment, type Moment } from '../core/picture/undo.ts';

export type WorkerIn =
  /** Start a new live picture of this object. */
  | { k: 'start'; object: ObjectName }
  | { k: 'line'; pose: Pose }
  /** Build a whole picture from per-line poses (undo, compare). */
  | { k: 'build'; id: number; object: ObjectName; poses: Pose[] }
  /** Effect of removing each moment, in the order given. */
  | { k: 'rank'; id: number; object: ObjectName; poses: Pose[]; moments: Moment[] }
  /** Brightness scale for an object: the brightest point of its still picture. */
  | { k: 'scale'; id: number; object: ObjectName };

export type WorkerOut =
  | { k: 'picture'; data: Float32Array; lines: number }
  | { k: 'built'; id: number; data: Float32Array }
  | { k: 'ranked'; id: number; effects: number[] }
  | { k: 'scale'; id: number; scale: number };

const caches = new Map<ObjectName, SpectrumCache>();
function cacheFor(object: ObjectName): SpectrumCache {
  let c = caches.get(object);
  if (!c) { c = new SpectrumCache(object); caches.set(object, c); }
  return c;
}

let scan: LineScan | null = null;

function post(msg: WorkerOut, transfer: Transferable[] = []): void {
  (self as unknown as Worker).postMessage(msg, transfer);
}

self.onmessage = (e: MessageEvent<WorkerIn>) => {
  const msg = e.data;
  switch (msg.k) {
    case 'start':
      scan = new LineScan(cacheFor(msg.object));
      return;
    case 'line': {
      if (!scan || scan.complete) return;
      scan.addLine(msg.pose);
      // A new picture every four lines and at the end (spec section 11).
      if (scan.linesDone % 4 === 0 || scan.complete) {
        const data = scan.picture();
        post({ k: 'picture', data, lines: scan.linesDone }, [data.buffer]);
      }
      return;
    }
    case 'build': {
      const data = buildPicture(cacheFor(msg.object), msg.poses);
      post({ k: 'built', id: msg.id, data }, [data.buffer]);
      return;
    }
    case 'rank': {
      const cache = cacheFor(msg.object);
      const actual = buildPicture(cache, msg.poses);
      const effects = msg.moments.map((m) => pictureDifference(actual, buildPicture(cache, undoMoment(msg.poses, m)), actual));
      post({ k: 'ranked', id: msg.id, effects });
      return;
    }
    case 'scale': {
      const still = stillPicture(cacheFor(msg.object));
      let max = 0;
      for (const v of still) if (v > max) max = v;
      post({ k: 'scale', id: msg.id, scale: max });
      return;
    }
  }
};
