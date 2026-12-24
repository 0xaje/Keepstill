import { expect, it, vi } from 'vitest';
import { appendAttempt, retryAttempt } from '../src/renderer/attempts.ts';
import type { Attempt } from '../src/renderer/results.tsx';

const a: Attempt = {
  number: 1, demo: false, kind: 'head', object: 'seed_pod', scale: 1,
  parts: [], partSeconds: 45, perHold: 256, holdSeconds: 0,
};

it('demo retries and missing history cannot call live start', () => {
  const demo = vi.fn(), live = vi.fn();
  retryAttempt({ demo: true }, demo, live);
  retryAttempt(undefined, demo, live);
  expect(demo).toHaveBeenCalledTimes(2);
  expect(live).not.toHaveBeenCalled();
  retryAttempt(a, demo, live);
  expect(live).toHaveBeenCalledTimes(1);
});

it('keeps matching attempts in order', () => {
  expect(appendAttempt([a], a).map(t => t.number)).toEqual([1, 2]);
});

it.each<Partial<Attempt>>([
  { demo: true }, { kind: 'body' }, { object: 'pocket_watch' }, { partSeconds: 60 },
  { perHold: 64 }, { holdSeconds: 5 }, { pattern: 'out' },
])('resets history on a changed condition %o', change => {
  const next = { ...a, ...change };
  expect(appendAttempt([a], next)).toEqual([next]);
});
