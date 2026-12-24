import { plainWords } from './wording.ts';
import { withRate } from './probeFile.ts';
import { live } from './probeMetrics.ts';

// ---------- status line -------------------------------------------------------------

let lastLm = 0, lastChest = 0;
export function showStatus(): void {
  const lmHz = live.lmFrames - lastLm, chestHz = live.chestSamples - lastChest;
  lastLm = live.lmFrames; lastChest = live.chestSamples;
  const stablePct = live.chestSamples ? Math.round((100 * live.chestStable) / live.chestSamples) : 0;
  const words = live.lastCode >= 0 ? plainWords(live.lastCode) : 'Waiting for the camera...';
  const rate = withRate ? `  breathing ${Number.isFinite(live.lastRate) ? live.lastRate.toFixed(1) : '...'}/min` : '';
  const delay = Number.isFinite(live.lastDelayMs) ? live.lastDelayMs.toFixed(0) : '?';
  process.stdout.write('\r' + fit(
    `  face ${lmHz}/s (${live.pointsPerFrame} pts)  chest ${chestHz}/s, stable ${stablePct}%${rate}  delay ${delay} ms  ${words}`,
  ));
}

/** Keep the line shorter than the window, so it rewrites in place instead of wrapping. */
function fit(text: string): string {
  const width = Math.max(40, (process.stdout.columns ?? 120) - 1);
  return text.length > width ? text.slice(0, width - 1) + '…' : text.padEnd(width);
}

// ---------- run -----------------------------------------------------------------------

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function waitForKey(): Promise<'go' | 'stop'> {
  return new Promise((resolveKey) => {
    const onData = (d: Buffer) => {
      const s = d.toString();
      process.stdin.off('data', onData);
      resolveKey(s === '\r' || s === '\n' ? 'go' : 'stop');
    };
    process.stdin.on('data', onData);
  });
}
