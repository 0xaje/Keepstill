import type { Attempt } from './results.tsx';

export function retryAttempt(previous: Pick<Attempt, 'demo'> | undefined, demo: () => void, live: () => void) {
  if (!previous || previous.demo) demo();
  else live();
}

export function comparable(a: Attempt, b: Attempt) {
  return !!a.demo === !!b.demo && a.object === b.object && a.kind === b.kind &&
    a.partSeconds === b.partSeconds && a.holdSeconds === b.holdSeconds &&
    a.perHold === b.perHold && a.parts.length === b.parts.length && a.pattern === b.pattern;
}

/** Discard incompatible history before it can be offered on the comparison screen. */
export function appendAttempt(previous: Attempt[], next: Attempt): Attempt[] {
  const history = previous.filter(item => comparable(item, next));
  return [...history, { ...next, number: history.length + 1 }];
}
