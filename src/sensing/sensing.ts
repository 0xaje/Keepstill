// Sensing process (spec section 8, part 1). Runs the Presage SmartSpectra SDK and nothing else,
// in an Electron utility process. It turns face points into a head pose here, so raw face points
// never leave this process. The key arrives in this process's environment only.
// Main ends this process to stop: the operating system then frees the camera at once,
// without waiting for the SDK's own stop (measured at 584 to 710 ms on 22 Dec 2026).

import type { SensingCommand, SensingEvent } from '../shared/messages.ts';
import { LivePose } from '../core/movement/live.ts';
import { FrozenDetector } from '../core/movement/frozen.ts';
import type { Point } from '../core/movement/pose.ts';

// Loaded the CommonJS way, because the SDK is CommonJS and this file is bundled to CommonJS.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const SDK = require('@smartspectra/node-sdk') as typeof import('@smartspectra/node-sdk');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Messages = require('@smartspectra/node-sdk/messages') as typeof import('@smartspectra/node-sdk/messages');
const { SmartSpectraSDK, CameraSelection, MetricType } = SDK;

interface ParentPort {
  postMessage(message: unknown): void;
  on(event: 'message', listener: (e: { data: unknown }) => void): void;
}
const port = (process as unknown as { parentPort: ParentPort }).parentPort;

const apiKey = process.env.SMARTSPECTRA_API_KEY?.trim() ?? '';
delete process.env.SMARTSPECTRA_API_KEY;
/** Never let the key out, even inside an SDK message. */
const scrub = (s: string): string => (apiKey ? s.split(apiKey).join('[key hidden]') : s);
const send = (e: SensingEvent): void => port.postMessage(e);

const toNum = (x: unknown): number => {
  if (typeof x === 'number') return x;
  if (x && typeof (x as { toNumber?: () => number }).toNumber === 'function') return (x as { toNumber: () => number }).toNumber();
  return Number(x ?? 0);
};

// Breathing rate is a live signal the challenge names; chest breathing moves the body picture.
// TALKING marks speech on the timeline (spec section 10); it never changes the picture.
// No heart signals are requested (spec section 16).
const BASE_METRICS = [MetricType.FACE_LANDMARKS, MetricType.CHEST_BREATHING, MetricType.BREATHING_RATE];
const makeSdk = (withTalking: boolean) => new SmartSpectraSDK({
  apiKey,
  enableTelemetry: false,
  requestedMetrics: withTalking ? [...BASE_METRICS, MetricType.TALKING] : BASE_METRICS,
});

const pose = new LivePose();
// Presage can keep repeating the last face points after the face has gone, with a "fine" camera code.
// Repeated points are not sent as poses, so the scan waits exactly as it does when the face is lost.
const frozen = new FrozenDetector();
let wasFrozen = false;
const last = { lm: 0, chest: 0, rate: 0, talk: 0 };
let wasReady = false;

const onMetrics = (buf: Uint8Array): void => {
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

let sdk = makeSdk(true);
const listen = (s: typeof sdk): void => {
  s.on('metrics', onMetrics);
  s.on('validationStatus', (code) => send({ k: 'quality', rx: Date.now(), code }));
  s.on('processingStatus', () => { /* not needed yet */ });
  s.on('error', (code, message, retryable) => send({ k: 'error', code, message: scrub(message ?? ''), retryable }));
};
listen(sdk);

/** Start the camera. If Presage will not run with TALKING on this computer, start without it. */
function startSdk(): void {
  try {
    sdk.useCamera(CameraSelection.default, { width: 1280, height: 720, fps: 30 });
    sdk.start();
    send({ k: 'talking_available', available: true });
  } catch {
    sdk = makeSdk(false);
    listen(sdk);
    sdk.useCamera(CameraSelection.default, { width: 1280, height: 720, fps: 30 });
    sdk.start();
    send({ k: 'talking_available', available: false });
  }
}

port.on('message', ({ data }) => {
  const cmd = data as SensingCommand;
  if (cmd.k === 'rebase') { pose.rebase(); frozen.reset(); }
  if (cmd.k === 'start') {
    try {
      startSdk();
      send({ k: 'running' });
    } catch (e) {
      const err = e as { code?: number; message?: string };
      send({ k: 'error', code: err.code ?? -1, message: scrub(err.message ?? String(e)), retryable: false });
    }
  }
});

let cameras = 0;
try { cameras = SmartSpectraSDK.availableCameras().length; } catch { /* reported as 0 */ }
send({ k: 'ready', sdkVersion: SmartSpectraSDK.version, cameras });
