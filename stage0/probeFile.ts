import { createWriteStream, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { type Line } from './recording.ts';
import { SmartSpectraSDK, MetricType } from './probeSdk.ts';
import { args, test, pattern, protocolOptions } from './probeArgs.ts';

// ---------- recording -----------------------------------------------------------

export const requested: { name: string; code: number }[] = [
  { name: 'FACE_LANDMARKS', code: MetricType.FACE_LANDMARKS },
  { name: 'CHEST_BREATHING', code: MetricType.CHEST_BREATHING },
  // Second real breathing signal, compared with the chest for breath-holds (decision 22 Dec 2026).
  { name: 'ABDOMEN_BREATHING', code: MetricType.ABDOMEN_BREATHING },
];
// Breathing rate is a live signal the challenge names, so Keepstill always shows it (decision 22 Dec 2026).
export const withRate = !args['no-rate'];
if (withRate) requested.push({ name: 'BREATHING_RATE', code: MetricType.BREATHING_RATE });

const startedAtUs = Date.now() * 1000;
const recDir = resolve('recordings');
mkdirSync(recDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const tag = test === 'move' ? `${test}-${protocolOptions.stepMm}mm` : test;
export const recPath = join(recDir, `${stamp}-${tag}${withRate ? '' : '-norate'}.jsonl`);
export const out = createWriteStream(recPath, { flags: 'wx' });
export const write = (line: Line) => out.write(JSON.stringify(line) + '\n');
export const nowUs = () => Date.now() * 1000;

write({
  k: 'meta',
  sdkVersion: SmartSpectraSDK.version,
  test,
  requestedMetrics: requested.map((r) => r.name),
  telemetry: false,
  startedAtUs,
  args: {
    seconds: protocolOptions.seconds, step: protocolOptions.stepMm, trials: protocolOptions.trials,
    count: protocolOptions.count, hold: protocolOptions.holdS, pattern,
    withRate, voice: args.voice!, noise: args.noise!, net: args.net!,
    label: (args.label ?? '').slice(0, 80),
  },
});
