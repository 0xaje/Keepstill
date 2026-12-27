import { utilityProcess, type UtilityProcess } from 'electron';
import { join } from 'node:path';
import { readKey } from './keyStore.ts';
import { type SensingEvent, type SensingState } from '../shared/messages.ts';
import { win } from './main.ts';
import { record, recordLine, openRecord } from './recording.ts';

export let sensing: UtilityProcess | null = null;
let stopRequestedAt: number | null = null;
/** Why the current stop was asked for: the person, or the computer going to sleep. */
let stopReason: 'stop' | 'sleep' = 'stop';

function sendState(s: SensingState): void {
  win?.webContents.send('ks:state', s);
  // Test switch: the state and reason only (no detail text), so stops can be explained afterwards.
  if (record) recordLine({ k: 'state', state: s.state, reason: 'reason' in s ? s.reason : undefined, at: Date.now() });
}
let pending: symbol | null = null;
let restart = false;

export async function startSensing(): Promise<void> {
  if (sensing) {
    if (stopRequestedAt !== null) restart = true;
    return;
  }
  if (pending) return;
  const request = pending = Symbol();
  sendState({ state: 'starting' });
  openRecord();
  let key = '';
  try { key = await readKey(); } catch { /* report an unavailable key below */ }
  if (pending !== request) return;
  pending = null;
  if (!key) {
    sendState({ state: 'stopped', reason: 'no_key' });
    return;
  }
  stopRequestedAt = null;
  let child: UtilityProcess;
  try {
    child = utilityProcess.fork(join(__dirname, 'sensing.cjs'), [], {
      serviceName: 'Keepstill sensing',
      env: { ...process.env, SMARTSPECTRA_API_KEY: key },
      // The SDK's own console output is dropped, so nothing it prints can reach a log.
      stdio: 'ignore',
    });
  } catch {
    sendState({ state: 'stopped', reason: 'crash' });
    return;
  }
  sensing = child;
  child.on('message', (e: SensingEvent) => {
    if (stopRequestedAt !== null || child !== sensing) return;
    if (e.k === 'ready') child.postMessage({ k: 'start' });
    if (e.k === 'running') sendState({ state: 'running' });
    // Numbers only: chest values, head pose (derived; raw face points never leave sensing), talking, quality.
    if (record && (e.k === 'chest' || e.k === 'quality' || e.k === 'pose' || e.k === 'frozen' || e.k === 'talking' || e.k === 'talking_available')) recordLine(e);
    // Error code only: the SDK's message text is never saved.
    if (record && e.k === 'error') recordLine({ k: 'error', code: e.code, retryable: e.retryable });
    win?.webContents.send('ks:event', e);
    if (e.k === 'error') stopSensing();
  });
  child.on('exit', (code) => {
    if (sensing === child) sensing = null;
    // The record stays open: the results screen's numbers are saved after the camera stops.
    if (stopRequestedAt !== null) {
      sendState({ state: 'stopped', reason: stopReason, ms: performance.now() - stopRequestedAt });
    } else {
      sendState({ state: 'stopped', reason: 'crash', detail: `exit code ${code}` });
    }
    stopRequestedAt = null;
    stopReason = 'stop';
    if (restart) { restart = false; void startSensing(); }
  });
}

/** End the sensing process at once. The operating system frees the camera when it ends. */
export function stopSensing(reason: 'stop' | 'sleep' = 'stop'): void {
  restart = false;
  if (reason === 'sleep' && !pending && !sensing) return;
  pending = null;
  if (!sensing) {
    sendState({ state: 'stopped', reason, ms: 0 });
    return;
  }
  if (reason === 'sleep') stopReason = reason;
  if (stopRequestedAt !== null) return;
  stopRequestedAt = performance.now();
  // Hard kill: the operating system ends the process at once and frees the camera.
  // (A polite stop would wait for the SDK, which took 584 to 710 ms on 22 Dec.)
  const pid = sensing.pid;
  try {
    if (pid !== undefined) process.kill(pid, 'SIGKILL');
    else sensing.kill();
  } catch {
    sensing.kill();
  }
}
