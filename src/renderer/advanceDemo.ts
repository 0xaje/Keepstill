import { DEMO_SECONDS } from '../core/session/demo.ts';
import { GRID } from '../core/picture/objects.ts';
import { WARNING_MS, DemoRun } from './demoRun.ts';

export function advanceDemo(run: DemoRun): void {
  const now = performance.now();
  if (run.stage === 'warning') {
    if (now - run.start >= WARNING_MS) {
      run.stage = 'scanning';
      run.start = now;
      run.io.sound.part('knock');
    }
    return;
  }
  if (run.stage !== 'scanning' || !run.current) return;
  const rec = run.current;
  const due = Math.min(GRID, Math.floor((now - run.start) / (rec.lineSeconds * 1000)));
  while (rec.poses.length < due) {
    const p = run.poses[rec.poses.length]!;
    rec.poses.push(p);
    rec.breath!.push(Number.NaN);
    rec.talk!.push(false);
    run.io.pictures.line(p);
  }
  rec.scanningMs = now - run.start;
  const cue = rec.poses.length >= GRID / 2 ? 'Halfway.' : '';
  if (cue && cue !== run.lastCue) { run.lastCue = cue; run.io.voice.say(cue); }
  if (rec.poses.length >= GRID) {
    rec.scanningMs = DEMO_SECONDS * 1000;
    run.results.push(rec);
    run.current = null;
    run.finish();
  }
}
