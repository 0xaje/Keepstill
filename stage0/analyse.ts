// Reads stage 0 recordings and prints the go or no-go table (spec section 22).
// Usage: npm run analyse -- recordings/<file>.jsonl [more files...]
// Prints numbers only. It never prints face points or the key.

import { globSync, readFileSync } from 'node:fs';
import { analyseHolds, analyseMove, analyseStill, falseKeeps, type TraceName, separateSteps, summarise, type MoveTrial, type Summary } from './analysis.ts';
import { parseRecording, type Recording } from './recording.ts';

// PowerShell does not expand wildcards for other programs, so expand them here.
const files = process.argv.slice(2)
  .filter((a) => !a.startsWith('--'))
  .flatMap((a) => (/[*?]/.test(a) ? globSync(a.replace(/\\/g, '/')).sort() : [a]));
if (files.length === 0) {
  console.error('Give one or more recordings: npm run analyse -- recordings/<file>.jsonl');
  process.exit(2);
}

const f = (n: number | null | undefined, d = 2) => (n === null || n === undefined || Number.isNaN(n) ? 'n/a' : n.toFixed(d));
const pct = (n: number | null | undefined) => (n === null || n === undefined ? 'n/a' : `${Math.round(n * 100)}%`);

function printSummary(name: string, s: Summary): void {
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

const recs: { name: string; rec: Recording }[] = [];
for (const file of files) {
  try {
    recs.push({ name: file, rec: parseRecording(readFileSync(file, 'utf8')) });
  } catch (e) {
    console.error(`Could not read ${file}: ${String(e)}`);
  }
}

const stills: string[] = [];
const moves = new Map<number, MoveTrial[]>();
const blank = () => ({ holdsKept: 0, holdsTotal: 0, holdsNotSeen: 0, earlyMarked: 0, earlyTotal: 0, earlyNotSeen: 0, falseKept: 0, falseTried: 0 });
const counts: Record<TraceName, ReturnType<typeof blank>> = { chest: blank(), belly: blank() };
const stableRows: string[] = [];

for (const { name, rec } of recs) {
  const s = summarise(rec);
  printSummary(name, s);
  stableRows.push(`    ${s.breathingRate ? 'with BREATHING_RATE   ' : 'without BREATHING_RATE'}: chest stable ${pct(s.chest.stableFraction)} over ${s.chest.samples} samples  (${name})`);

  if (rec.meta.test === 'still') {
    const r = analyseStill(rec);
    if (!r) { console.log('    still: not enough face data'); continue; }
    console.log(`    still: camera jitter 95% within ${f(r.p95Jitter)} ${r.units} (smoothed); slow head drift up to ${f(r.p95Drift)} ${r.units}; total ${f(r.p95SmoothedShift)} smoothed, ${f(r.p95RawShift)} raw`);
    console.log(`           jitter SD x ${f(r.jitterSdX)} y ${f(r.jitterSdY)}; still limit (3x jitter) ${f(r.stillLimit)} ${r.units}`);
    stills.push(`${f(r.p95Jitter)} ${r.units}${r.meetsGoal === null ? ' (no mm scale)' : r.meetsGoal ? ' (under 1 mm)' : ' (OVER 1 mm)'}`);
  }
  if (rec.meta.test === 'move') {
    const r = analyseMove(rec);
    for (const t of r.trials) {
      console.log(`    move trial ${t.trial}: expected ${t.expectedMm} mm, measured ${t.measured === null ? `n/a (${t.note})` : `${f(t.measured)} ${r.units}`}`);
      const list = moves.get(t.expectedMm) ?? [];
      list.push(t);
      moves.set(t.expectedMm, list);
    }
  }
  if (rec.meta.test === 'holds' || rec.meta.test === 'early') {
    const traces: TraceName[] = rec.abdomen.length ? ['chest', 'belly'] : ['chest'];
    for (const which of traces) {
      const c = counts[which];
      const r = analyseHolds(rec, which);
      console.log(`    ${which} trace: normal breath height ${f(r.normalHeight, 4)} from ${r.settleBreaths} settling breaths`);
      const holdMs = (rec.cues.find((x) => x.name === 'hold')?.holdS ?? 8) * 1000;
      const fk = falseKeeps(rec, holdMs, which);
      if (fk) {
        console.log(`      false keeps (pretend holds during normal breathing): ${fk.kept} of ${fk.tried}${fk.kept ? '  <-- PROBLEM' : ''}`);
        c.falseKept += fk.kept; c.falseTried += fk.tried;
      }
      for (const t of r.trials) {
        const x = t.result;
        const words = x.result === 'kept' ? `kept (last ${f(x.heldMs / 1000, 1)} s judged still)`
          : x.result === 'breath' ? `a breath came at ${f(x.breathAtMs / 1000, 1)} s`
          : `not seen (${x.reason})`;
        const cue = t.breatheNowAtS !== undefined ? `, "breathe now" at ${t.breatheNowAtS} s -> ${t.markedNearCue ? 'marked' : 'NOT marked'}` : '';
        console.log(`      hold ${t.trial}: ${words}${cue}`);
        if (rec.meta.test === 'holds') {
          if (x.result === 'not_seen') c.holdsNotSeen++;
          else { c.holdsTotal++; if (x.result === 'kept') c.holdsKept++; }
        } else {
          if (x.result === 'not_seen') c.earlyNotSeen++;
          else { c.earlyTotal++; if (t.markedNearCue) c.earlyMarked++; }
        }
      }
    }
  }
}

console.log('\n================ GO OR NO-GO (spec section 22) ================');
console.log(`Camera jitter (goal: under about 1 mm 95% of the time, 3 runs): ${stills.length ? stills.join(' | ') : 'no still runs'}`);
const sizes = [...moves.keys()].sort((a, b) => a - b);
if (sizes.length >= 2) {
  const sep = separateSteps(moves.get(sizes[0]!)!, moves.get(sizes.at(-1)!)!);
  if (sep) {
    console.log(`Known movement ${sizes[0]} vs ${sizes.at(-1)} mm: means ${f(sep.smallMean)} and ${f(sep.largeMean)}; ` +
      `seen ${sep.smallSeen + sep.largeSeen} of ${sep.total} (at least half the step); ` +
      `told apart ${pct(sep.accuracy)} at threshold ${f(sep.threshold)} (proposed goal: 90% or more)`);
  }
} else {
  console.log(`Known movement: need runs at two step sizes (have: ${sizes.join(', ') || 'none'})`);
}
for (const which of ['chest', 'belly'] as const) {
  const c = counts[which];
  if (!c.holdsTotal && !c.holdsNotSeen && !c.earlyTotal && !c.earlyNotSeen) continue;
  // "Not seen" holds are not recognised: they count against the goal, they are not left out.
  const holds = c.holdsTotal + c.holdsNotSeen;
  const early = c.earlyTotal + c.earlyNotSeen;
  console.log(`Breath-holds, ${which} (goal: at least 18 of 20): ${c.holdsKept} of ${holds} recognised as kept` +
    ` (${c.holdsTotal - c.holdsKept} marked as a breath, ${c.holdsNotSeen} not seen)`);
  console.log(`False keeps during normal breathing, ${which} (goal: none): ${c.falseKept} of ${c.falseTried}`);
  if (early) console.log(`Early breaths, ${which} (goal: at least 9 of 10): ${c.earlyMarked} of ${early} marked near the cue (${c.earlyNotSeen} not seen)`);
}
console.log('Chest "stable" flag:');
console.log(stableRows.join('\n'));
console.log('Noise and dim screen: compare runs made with --noise and a dimmed screen against plain runs above.');
console.log('Network: see "connected to" lines for runs made with --net.');
