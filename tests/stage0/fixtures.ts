export const T0 = 1_700_000_000_000; // ms
export const us = (ms: number) => Math.round(ms * 1000);
export const base = { seconds: 60, stepMm: 3, trials: 10, count: 8, holdS: 8, pattern: 'out' as const };
