// Stage 1 check: renders SIMULATED movements through the picture engine, prints the
// difference from the still picture, how long the work takes, and writes contact sheets
// to out/ (git-ignored). Every image and number here comes from SIMULATED movement.
//
// Run: npm run engine-check

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildPicture, SpectrumCache, stillPicture, type Pose } from '../src/core/picture/engine.ts';
import { simulatedPoses, type SimulatedPattern } from '../src/core/picture/movements.ts';
import { GRID, OBJECT_LABELS, OBJECT_NAMES } from '../src/core/picture/objects.ts';
import { findMoments, pictureDifference, rankMoments, undoMoments } from '../src/core/picture/undo.ts';
import { greyPng } from './png.ts';

const CASES: { label: string; pattern: SimulatedPattern }[] = [
  { label: 'Still', pattern: { kind: 'still' } },
  { label: 'One 3 mm slip that stays', pattern: { kind: 'slip', atLine: 128, dxMm: 3 } },
  { label: 'One 2-degree tilt that stays', pattern: { kind: 'tilt', atLine: 128, tiltDeg: 2 } },
  { label: 'Brief 4 mm twitch near the middle', pattern: { kind: 'twitch', atLine: 125, lines: 6, dxMm: 4 } },
  { label: 'Same twitch near the start', pattern: { kind: 'twitch', atLine: 2, lines: 6, dxMm: 4 } },
  { label: 'Breathing throughout', pattern: { kind: 'breathing', periodLines: 23, stretch: 0.02, dyMm: 2 } },
];

const outDir = resolve('out');
mkdirSync(outDir, { recursive: true });
const pct = (x: number) => `${(x * 100).toFixed(0)}%`;

console.log('SIMULATED movement only. 256 lines, 240 mm field, lines collected in order.\n');

for (const name of OBJECT_NAMES) {
  const cache = new SpectrumCache(name);
  const t0 = performance.now();
  const clean = stillPicture(cache);
  const firstMs = performance.now() - t0;
  let peak = 0;
  for (const v of clean) peak = Math.max(peak, v);

  const gap = 4;
  const W = CASES.length * GRID + (CASES.length - 1) * gap;
  const H = 2 * GRID + gap;
  const sheet = new Uint8Array(W * H).fill(40);
  const paint = (pic: Float32Array, col: number, row: number) => {
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        const v = Math.max(0, Math.min(1, pic[y * GRID + x]! / peak));
        sheet[(row * (GRID + gap) + y) * W + col * (GRID + gap) + x] = Math.round(v * 255);
      }
    }
  };

  console.log(`${OBJECT_LABELS[name]} (first still picture ${firstMs.toFixed(0)} ms)`);
  CASES.forEach(({ label, pattern }, col) => {
    const poses: Pose[] = simulatedPoses(pattern);
    const t1 = performance.now();
    const pic = buildPicture(cache, poses);
    const buildMs = performance.now() - t1;
    const moments = findMoments(poses);
    const t2 = performance.now();
    const repaired = buildPicture(cache, undoMoments(poses, moments));
    const undoMs = performance.now() - t2;
    const ranked = moments.length ? rankMoments(cache, poses, moments) : [];
    paint(pic, col, 0);
    paint(repaired, col, 1);
    console.log(
      `  ${label.padEnd(36)} differs ${pct(pictureDifference(pic, clean, clean)).padStart(4)}` +
      `  moments ${moments.length}${moments.some((m) => m.lasting) ? ' (lasting)' : ''}` +
      `  after undo ${pct(pictureDifference(repaired, clean, clean)).padStart(3)}` +
      `  build ${buildMs.toFixed(0)} ms, undo ${undoMs.toFixed(0)} ms` +
      (ranked.length ? `, biggest moment at line ${ranked[0]!.moment.startLine}` : ''),
    );
  });
  const file = join(outDir, `SIMULATED-engine-check-${name}.png`);
  writeFileSync(file, greyPng(sheet, W, H));
  console.log(`  sheet: ${file} (top: with movement, bottom: after undo)\n`);
}
