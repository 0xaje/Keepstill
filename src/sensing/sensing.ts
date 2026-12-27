import { type SensingCommand, type SensingEvent } from '../shared/messages.ts';
import { pose, frozen, onMetrics } from './metrics.ts';

// Sensing process (spec section 8, part 1). Runs the Presage SmartSpectra SDK and nothing else,
// in an Electron utility process. It turns face points into a head pose here, so raw face points
// never leave this process. The key arrives in this process's environment only.
// Main ends this process to stop: the operating system then frees the camera at once,
// without waiting for the SDK's own stop (measured at 584 to 710 ms on 22 Dec 2026).
// Loaded the CommonJS way, because the SDK is CommonJS and this file is bundled to CommonJS.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const SDK = require('@smartspectra/node-sdk') as typeof import('@smartspectra/node-sdk');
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
export const send = (e: SensingEvent): void => port.postMessage(e);

// Breathing rate is a live signal the challenge names; chest breathing moves the body picture.
// TALKING is available for developer checks only. It is hidden in results and never changes the picture.
// No heart signals are requested (spec section 16).
const BASE_METRICS = [MetricType.FACE_LANDMARKS, MetricType.CHEST_BREATHING, MetricType.BREATHING_RATE];
const makeSdk = (withTalking: boolean) => new SmartSpectraSDK({
  apiKey,
  enableTelemetry: false,
  requestedMetrics: withTalking ? [...BASE_METRICS, MetricType.TALKING] : BASE_METRICS,
});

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
