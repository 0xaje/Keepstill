// Replays a numbers-only body record (test switch) through the real body code and prints the marks.
// Usage: node scripts/replay-body.ts recordings/body-<time>.jsonl
import { readFileSync } from 'node:fs';
import { collectSeconds, holdMovement, holdWindow, markBodyMoments, bodyMomentWords } from '../src/core/session/body.ts';
import type { Pose } from '../src/core/picture/engine.ts';

const rows = readFileSync(process.argv[2]!, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const chest = rows.filter((r) => r.k === 'chest' && Number.isFinite(r.v)).map((r) => ({ t: r.t as number, v: r.v as number }));
const reads = rows.filter((r) => r.note?.k === 'hold_read').map((r) => r.note);
const holdSeconds = Math.round((reads[0].endWall - reads[0].startWall) / 1000);
const perHold = 64;
// --release: read a window of the same length that ends 2 s after "Breathe normally", so it holds the
// real breath the person was told to take. Used to check that a real breath is marked.
const release = process.argv.includes('--release');
const poses: Pose[] = [];
for (const n of reads) {
  const w = holdWindow(n.startWall, n.endWall);
  // Move the window so it ends 2 s (trace time) after "Breathe normally".
  const move = release ? n.endWall + 1000 + 2000 - w.toT : 0;
  const fromT = w.fromT + move;
  const toT = w.toT + move;
  const m = holdMovement(chest, fromT, toT, perHold, n.normalHeight);
  const peak = Math.max(...m.poses.map((p) => Math.abs(p.dyMm)));
  console.log(`hold ${n.hold + 1}: seen ${m.seen}, biggest movement ${(peak / 6 * 100).toFixed(0)}% of a normal breath`);
  poses.push(...m.poses);
}
const marks = markBodyMoments({ poses, lineSeconds: collectSeconds(holdSeconds) / perHold, waitingMs: 0, scanningMs: 1 }, perHold);
console.log(marks.length === 0 ? 'Marks: none' : `Marks:\n${marks.map((m) => `  ${bodyMomentWords(m.startLine, perHold, holdSeconds)}`).join('\n')}`);
