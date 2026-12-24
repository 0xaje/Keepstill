import { LivePose } from '../core/movement/live.ts';
import { FrozenDetector } from '../core/movement/frozen.ts';
import { type Point } from '../core/movement/pose.ts';
import { send } from './sensing.ts';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Messages = require('@smartspectra/node-sdk/messages') as typeof import('@smartspectra/node-sdk/messages');
const toNum = (x: unknown): number => {
  if (typeof x === 'number') return x;
  if (x && typeof (x as { toNumber?: () => number }).toNumber === 'function') return (x as { toNumber: () => number }).toNumber();
  return Number(x ?? 0);
};

export const pose = new LivePose();
// Presage can keep repeating the last face points after the face has gone, with a "fine" camera code.
// Repeated points are not sent as poses, so the scan waits exactly as it does when the face is lost.
export const frozen = new FrozenDetector();
let wasFrozen = false;
const last = { lm: 0, chest: 0, rate: 0, talk: 0 };
let wasReady = false;

export const onMetrics = (buf: Uint8Array): void => {
  const rx = Date.now();
  let m;
  try { m = Messages.decodeMetrics(buf); } catch { return; }
  for (const l of m.face?.landmarks ?? []) {
    const t = toNum(l.timestamp) / 1000;
    if (t <= last.lm) continue;
    last.lm = t;
    const points: Point[] = (l.value ?? []).map((p) => ({ x: p.x ?? Number.NaN, y: p.y ?? Number.NaN }));
    const out = pose.push({ t, points, reset: !!l.reset });
    if (out) {
      wasReady = true;
      const isFrozen = frozen.push(out);
      if (isFrozen !== wasFrozen) { wasFrozen = isFrozen; send({ k: 'frozen', rx, frozen: isFrozen }); }
      if (!isFrozen) send({ k: 'pose', t, rx, dxMm: out.dxMm, dyMm: out.dyMm, tiltDeg: out.tiltDeg, inMm: out.inMm });
    } else if (!pose.ready) {
      if (wasReady) wasReady = false;
      send({ k: 'referencing', rx });
    }
  }
  for (const c of m.breathing?.upperTrace ?? []) {
    const t = toNum(c.timestamp) / 1000;
    if (t <= last.chest) continue;
    last.chest = t;
    send({ k: 'chest', t, rx, v: c.value ?? Number.NaN, stable: !!c.stable });
  }
  for (const r of m.breathing?.rate ?? []) {
    const t = toNum(r.timestamp) / 1000;
    if (t <= last.rate) continue;
    last.rate = t;
    send({ k: 'rate', t, rx, perMin: r.value ?? Number.NaN, stable: !!r.stable });
  }
  for (const s of m.face?.talking ?? []) {
    const t = toNum(s.timestamp) / 1000;
    if (t <= last.talk) continue;
    last.talk = t;
    send({ k: 'talking', t, rx, detected: !!s.detected, stable: !!s.stable });
  }
};
