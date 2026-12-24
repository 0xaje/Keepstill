import { globSync, readFileSync } from 'node:fs';
import { type Summary } from './analysis.ts';
import { parseRecording, type Recording } from './recording.ts';

// PowerShell does not expand wildcards for other programs, so expand them here.
const files = process.argv.slice(2)
  .filter((a) => !a.startsWith('--'))
  .flatMap((a) => (/[*?]/.test(a) ? globSync(a.replace(/\\/g, '/')).sort() : [a]));
if (files.length === 0) {
  console.error('Give one or more recordings: npm run analyse -- recordings/<file>.jsonl');
  process.exit(2);
}

export const f = (n: number | null | undefined, d = 2) => (n === null || n === undefined || Number.isNaN(n) ? 'n/a' : n.toFixed(d));
export const pct = (n: number | null | undefined) => (n === null || n === undefined ? 'n/a' : `${Math.round(n * 100)}%`);

export function printSummary(name: string, s: Summary): void {
  console.log(`\n=== ${name}`);
  if (s.simulated) console.log('    SIMULATED DATA, not a real recording');
  console.log(`    test ${s.test}, metrics ${s.requestedMetrics.join(' + ')}, ${f(s.durationS, 0)} s`);
  const L = s.landmarks;
  console.log(`    face points: ${L.frames} frames at ${f(L.hz, 1)}/s, ${L.pointsPerFrame ?? 'n/a'} points each, iris points ${L.irisPointsPresent ? 'present' : 'MISSING'}`);
  console.log(`      coordinates look like ${L.looksLike}` + (L.coordinateRange ? ` (x ${f(L.coordinateRange.minX)}..${f(L.coordinateRange.maxX)}, y ${f(L.coordinateRange.minY)}..${f(L.coordinateRange.maxY)})` : ''));
  console.log(`      stable ${pct(L.stableFraction)}, resets ${L.resets}`);
  console.log(`    chest trace: ${s.chest.samples} samples at ${f(s.chest.hz, 1)}/s, marked stable ${pct(s.chest.stableFraction)} (ever stable: ${s.chest.everStable ? 'yes' : 'NO'})`);
  if (s.breathingRate) console.log(`    breathing rate: ${s.breathingRate.samples} samples, stable ${pct(s.breathingRate.stableFraction)}`);
  console.log(`    delay from sample to arrival: median ${f(s.clock.medianDelayMs, 0)} ms, 95th ${f(s.clock.p95DelayMs, 0)} ms${s.clock.sameClock ? '' : ' (SDK clock differs from wall clock; cue times estimated)'}`);
  console.log(`    packets repeat earlier samples: ${s.packetsRepeatSamples ? 'yes' : 'no'}`);
  console.log(`    fields the SDK sent: ${s.fieldsSeen.join(', ') || 'none'}`);
  const v = Object.entries(s.validationSeconds).map(([k, x]) => `${k} ${f(x, 1)} s`).join(', ');
  console.log(`    camera status time: ${v || 'none reported'}`);
  const d = Object.entries(s.landmarksDuringStatus).map(([k, x]) => `${k} ${x}`).join(', ');
  console.log(`    face frames received during a non-ok status: ${d || 'none'}`);
  if (s.errors.length) console.log(`    errors: ${s.errors.map((e) => `${e.code} ${e.message}`).join(' | ')}`);
  if (s.remoteHosts.length) console.log(`    connected to: ${s.remoteHosts.join(', ')}`);
  if (s.stop) console.log(`    stop (${s.stop.reason}): sound off ${f(s.stop.soundOffMs, 0)} ms, sensing stopped ${f(s.stop.sensingStoppedMs, 0)} ms, SDK closed ${f(s.stop.destroyedMs, 0)} ms`);
}

export const recs: { name: string; rec: Recording }[] = [];
for (const file of files) {
  try {
    recs.push({ name: file, rec: parseRecording(readFileSync(file, 'utf8')) });
  } catch (e) {
    console.error(`Could not read ${file}: ${String(e)}`);
  }
}
