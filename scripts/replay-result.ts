// Re-marks the per-line poses saved by the test switch with the current moment rule.
// Usage: node --experimental-transform-types scripts/replay-result.ts <record> [out.jsonl]
import { readFileSync, writeFileSync } from 'node:fs';
import { markMoments, clockTime } from '../src/core/session/rehearsal.ts';
import { markBodyMoments } from '../src/core/session/body.ts';
import type { Pose } from '../src/core/picture/engine.ts';
const notes = readFileSync(process.argv[2]!, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((r) => r.note?.k === 'result').map((r) => r.note);
const out: string[] = [];
for (const n of notes) {
  const poses: Pose[] = [];
  for (let i = 0; i < n.poses.length; i += 4) poses.push({ dxMm: n.poses[i], dyMm: n.poses[i + 1], tiltDeg: n.poses[i + 2], stretch: n.poses[i + 3] });
  const rec = { poses, lineSeconds: n.lineSeconds, waitingMs: n.waitingMs, scanningMs: n.scanningMs };
  const ms = n.body ? markBodyMoments(rec, 64) : markMoments(rec, { shiftLimitMm: n.shiftLimitMm, tiltLimitDeg: n.tiltLimitDeg });
  console.log(`${n.body ? 'body' : 'head'} part ${n.part + 1}: ${ms.length} moments (was ${n.moments.length / 5})`);
  for (const m of ms) console.log(`  ${clockTime(m.atSeconds)}  lines ${m.startLine}-${m.endLine}  ${m.sizeMm.toFixed(2)} mm  ${m.tiltDeg.toFixed(2)} deg${m.lasting ? '  stayed' : ''}`);
  out.push(JSON.stringify({ note: { ...n, moments: ms.flatMap((m) => [m.startLine, m.endLine, m.atSeconds, m.sizeMm, m.tiltDeg]), order: ms.map((_, i) => i) } }));
}
if (process.argv[3]) writeFileSync(process.argv[3], out.join('\n') + '\n');
