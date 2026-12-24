import { reverse } from 'node:dns/promises';
import { scrub } from './probeArgs.ts';
import { recPath, out, write, nowUs } from './probeFile.ts';
import { silenceAll } from './probeAudio.ts';
import { remotes } from './probeNetwork.ts';
import { sdk } from './probeDevice.ts';

export const timers: { net?: NodeJS.Timeout; status?: NodeJS.Timeout } = {};
// ---------- stop ------------------------------------------------------------------

export let stopping: Promise<void> | null = null;

export function stopEverything(reason: string): Promise<void> {
  if (stopping) return stopping;
  stopping = (async () => {
    const t0 = performance.now();
    silenceAll();
    const soundOffMs = performance.now() - t0;
    if (timers.net) clearInterval(timers.net);
    if (timers.status) clearInterval(timers.status);
    let sensingStoppedMs: number | null = null;
    let destroyedMs: number | null = null;
    try {
      await sdk.stopAsync();
      sensingStoppedMs = performance.now() - t0;
      await sdk.destroy();
      destroyedMs = performance.now() - t0;
    } catch (e) {
      console.error('Stopping the SDK reported:', scrub(String(e)));
    }
    write({ k: 'stop', rx: nowUs(), reason, soundOffMs, sensingStoppedMs, destroyedMs });
    if (process.stdin.isTTY) process.stdin.setRawMode(false);
    process.stdin.pause();
    if (remotes.size) {
      console.log('\nInternet addresses this process connected to:');
      for (const r of remotes) {
        const host = r.slice(0, r.lastIndexOf(':')).replace(/^\[|\]$/g, '');
        const names = await reverse(host).catch(() => [] as string[]);
        console.log(`  ${r}  ${names.join(', ') || '(no reverse name)'}`);
      }
    }
    console.log(`\nStopped (${reason}). Sound off after ${soundOffMs.toFixed(0)} ms, ` +
      `sensing stopped after ${sensingStoppedMs?.toFixed(0) ?? '?'} ms, SDK closed after ${destroyedMs?.toFixed(0) ?? '?'} ms.`);
    await new Promise<void>((r) => out.end(r));
    console.log(`Recording: ${recPath}`);
    console.log(`Next: npm run analyse -- "${recPath}"`);
  })();
  return stopping;
}

process.on('SIGINT', () => void stopEverything('ctrl_c'));
