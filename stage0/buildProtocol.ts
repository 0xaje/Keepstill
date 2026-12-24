import { type TestName } from './recording.ts';
import { type Step, type ProtocolOptions, MIN_REST_MS, SETTLE_MS, validateOptions } from './protocols.ts';

function breathIn(pattern: 'out' | 'in'): Step[] {
  return pattern === 'out'
    ? [
        { name: 'prep_in', say: 'Breathe in.', durationMs: 3000 },
        { name: 'prep_out', say: 'Breathe out.', durationMs: 3000 },
      ]
    : [
        { name: 'prep_out', say: 'Breathe out.', durationMs: 3000 },
        { name: 'prep_in', say: 'Breathe in.', durationMs: 3000 },
      ];
}

export function buildProtocol(test: TestName, o: ProtocolOptions, random: () => number = Math.random): Step[] {
  const err = validateOptions(test, o);
  if (err) throw new RangeError(err);
  const ready: Step = { name: 'ready', say: 'Get comfortable and look at the camera. Starting soon.', durationMs: 5000 };
  switch (test) {
    case 'free':
      return [ready, { name: 'free', say: 'Sit normally and breathe normally.', durationMs: o.seconds * 1000 }];
    case 'still':
      return [ready, { name: 'still', say: 'Keep still.', durationMs: o.seconds * 1000 }];
    case 'move': {
      const steps: Step[] = [ready];
      for (let trial = 1; trial <= o.trials; trial++) {
        steps.push(
          { name: 'baseline', say: `Trial ${trial}. Hold still.`, durationMs: 4000, trial, stepMm: o.stepMm },
          { name: 'move', say: `Slide ${o.stepMm} millimetres to the side now.`, durationMs: 3000, trial, stepMm: o.stepMm },
          { name: 'after', say: 'Hold still.', durationMs: 4000, trial, stepMm: o.stepMm },
          { name: 'back', say: 'Slide back.', durationMs: 3000, trial, stepMm: o.stepMm },
        );
      }
      return steps;
    }
    case 'holds':
    case 'early': {
      const steps: Step[] = [ready, { name: 'settle', say: "Breathe normally. I'm learning how you breathe.", durationMs: SETTLE_MS }];
      for (let trial = 1; trial <= o.count; trial++) {
        steps.push(...breathIn(o.pattern).map((s) => ({ ...s, trial })));
        if (test === 'holds') {
          steps.push({ name: 'hold', say: 'Now hold.', durationMs: o.holdS * 1000, trial, holdS: o.holdS });
        } else {
          // Broken on purpose: a 10 second hold with "breathe now" between 3 and 7 seconds.
          const holdS = 10;
          const at = Math.round((3 + random() * 4) * 10) / 10;
          steps.push(
            { name: 'hold', say: 'Now hold.', durationMs: at * 1000, trial, holdS, breatheNowAtS: at },
            { name: 'breathe_now', say: 'Breathe now.', durationMs: (holdS - at) * 1000, trial, holdS, breatheNowAtS: at },
          );
        }
        steps.push({ name: 'release', say: 'Breathe normally.', durationMs: MIN_REST_MS, trial });
      }
      return steps;
    }
  }
}

export function protocolDurationMs(steps: readonly Step[]): number {
  return steps.reduce((s, x) => s + x.durationMs, 0);
}
