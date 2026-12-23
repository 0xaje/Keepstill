// Turns stage 0 recordings into the go or no-go numbers of spec section 22.
// Pure functions: no SDK, no file access. Times inside are milliseconds.

import { computePoseTrack, type LandmarkFrame, type Point } from '../src/core/movement/pose.ts';
import { OneEuroFilter } from '../src/core/movement/oneEuro.ts';
import { evaluateHold, normalBreathHeight, type HoldResult, type TraceSample } from '../src/core/breathing/breaths.ts';
import { median, percentile, standardDeviation } from '../src/core/stats.ts';
import type { CueLine, Recording } from './recording.ts';
import { validationName } from './wording.ts';

// ---------- time ---------------------------------------------------------------

export interface Clock {
  /** True when SDK sample times and wall-clock receive times share a clock. */
  sameClock: boolean;
  /** Median receive time minus sample time, ms. With a shared clock this is the delay. */
  medianDelayMs: number | null;
  p95DelayMs: number | null;
}

export function clockOf(rec: Recording): Clock {
  const d = rec.packets.filter((p) => p.ts > 0).map((p) => (p.rx - p.ts) / 1000);
  if (d.length === 0) return { sameClock: true, medianDelayMs: null, p95DelayMs: null };
  const m = median(d);
  return { sameClock: Math.abs(m) < 5000, medianDelayMs: m, p95DelayMs: percentile(d, 95) };
}

/** Cue time on the SDK's sample clock, ms. */
export function cueMs(rec: Recording, cue: CueLine, clock = clockOf(rec)): number {
  const t = cue.t / 1000;
  return clock.sameClock || clock.medianDelayMs === null ? t : t - clock.medianDelayMs;
}

export interface Window { start: number; end: number; cue: CueLine }

/** Time spans of every cue with this name. A span ends at the next cue. */
export function cueWindows(rec: Recording, name: string): Window[] {
  const clock = clockOf(rec);
  const lastSample = Math.max(
    rec.landmarks.at(-1)?.t ?? 0, rec.chest.at(-1)?.t ?? 0,
  ) / 1000;
  const out: Window[] = [];
  rec.cues.forEach((c, i) => {
    if (c.name !== name) return;
    const next = rec.cues[i + 1];
    out.push({ start: cueMs(rec, c, clock), end: next ? cueMs(rec, next, clock) : lastSample, cue: c });
  });
  return out;
}

// ---------- conversions --------------------------------------------------------

export function landmarkFrames(rec: Recording): LandmarkFrame[] {
  return rec.landmarks.map((l) => {
    const points: Point[] = [];
    for (let i = 0; i + 1 < l.xy.length; i += 2) points.push({ x: l.xy[i]!, y: l.xy[i + 1]! });
    return { t: l.t / 1000, points, reset: l.reset };
  });
}

export type TraceName = 'chest' | 'belly';

/** A breathing trace in ms, with Presage's reliable flag on each sample. */
export function chestTrace(rec: Recording, which: TraceName = 'chest'): TraceSample[] {
  return (which === 'chest' ? rec.chest : rec.abdomen).map((c) => ({ t: c.t / 1000, v: c.v, stable: c.stable }));
}

/** Validation code active at a time (ms), from the last event at or before it. */
export function codeAt(rec: Recording, tMs: number): number | null {
  let code: number | null = null;
  for (const v of rec.validation) {
    if (v.t / 1000 <= tMs) code = v.code;
    else break;
  }
  return code;
}

function fraction(xs: readonly boolean[]): number | null {
  if (xs.length === 0) return null;
  return xs.filter(Boolean).length / xs.length;
}

function rateHz(times: readonly number[]): number | null {
  if (times.length < 2) return null;
  const span = (times.at(-1)! - times[0]!) / 1e6;
  return span > 0 ? (times.length - 1) / span : null;
}

// ---------- general summary ----------------------------------------------------

export interface Summary {
  test: string;
  simulated: boolean;
  requestedMetrics: string[];
  durationS: number | null;
  landmarks: {
    frames: number;
    hz: number | null;
    pointsPerFrame: number | null;
    irisPointsPresent: boolean;
    coordinateRange: { minX: number; maxX: number; minY: number; maxY: number } | null;
    looksLike: 'pixels' | 'normalised 0 to 1' | 'unknown';
    stableFraction: number | null;
    resets: number;
  };
  chest: { samples: number; hz: number | null; stableFraction: number | null; everStable: boolean };
  breathingRate: { samples: number; stableFraction: number | null } | null;
  clock: Clock;
  packetsRepeatSamples: boolean;
  fieldsSeen: string[];
  /** Seconds spent in each validation status. */
  validationSeconds: Record<string, number>;
  /** Landmark frames received while each non-ok status was active. */
  landmarksDuringStatus: Record<string, number>;
  errors: { code: number; message: string }[];
  remoteHosts: string[];
  stop: Recording['stop'];
}

export function summarise(rec: Recording): Summary {
  const lm = rec.landmarks;
  const counts = lm.map((l) => l.xy.length / 2);
  let range: Summary['landmarks']['coordinateRange'] = null;
  if (lm.length > 0) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const stride = Math.max(1, Math.floor(lm.length / 200));
    for (let f = 0; f < lm.length; f += stride) {
      const xy = lm[f]!.xy;
      for (let i = 0; i + 1 < xy.length; i += 2) {
        minX = Math.min(minX, xy[i]!); maxX = Math.max(maxX, xy[i]!);
        minY = Math.min(minY, xy[i + 1]!); maxY = Math.max(maxY, xy[i + 1]!);
      }
    }
    if (Number.isFinite(minX)) range = { minX, maxX, minY, maxY };
  }
  const looksLike = !range ? 'unknown' : range.maxX <= 1.5 && range.maxY <= 1.5 ? 'normalised 0 to 1' : 'pixels';

  const allT = [...lm.map((l) => l.t), ...rec.chest.map((c) => c.t)];
  const durationS = allT.length > 1 ? (Math.max(...allT) - Math.min(...allT)) / 1e6 : null;
  const end = allT.length ? Math.max(...allT) : 0;

  const validationSeconds: Record<string, number> = {};
  rec.validation.forEach((v, i) => {
    const next = rec.validation[i + 1]?.t ?? end;
    const name = validationName(v.code);
    validationSeconds[name] = (validationSeconds[name] ?? 0) + Math.max(0, next - v.t) / 1e6;
  });
  const landmarksDuringStatus: Record<string, number> = {};
  for (const l of lm) {
    const c = codeAt(rec, l.t / 1000);
    if (c !== null && c !== 0) {
      const name = validationName(c);
      landmarksDuringStatus[name] = (landmarksDuringStatus[name] ?? 0) + 1;
    }
  }

  return {
    test: rec.meta.test,
    simulated: rec.meta.simulated === true,
    requestedMetrics: rec.meta.requestedMetrics,
    durationS,
    landmarks: {
      frames: lm.length,
      hz: rateHz(lm.map((l) => l.t)),
      pointsPerFrame: counts.length ? median(counts) : null,
      irisPointsPresent: counts.length > 0 && median(counts) >= 478,
      coordinateRange: range,
      looksLike,
      stableFraction: fraction(lm.map((l) => l.stable)),
      resets: lm.filter((l) => l.reset).length,
    },
    chest: {
      samples: rec.chest.length,
      hz: rateHz(rec.chest.map((c) => c.t)),
      stableFraction: fraction(rec.chest.map((c) => c.stable)),
      everStable: rec.chest.some((c) => c.stable),
    },
    breathingRate: rec.rate.length || rec.meta.requestedMetrics.includes('BREATHING_RATE')
      ? { samples: rec.rate.length, stableFraction: fraction(rec.rate.map((r) => r.stable)) }
      : null,
    clock: clockOf(rec),
    packetsRepeatSamples: rec.packets.some((p) => p.overlapped > 0),
    fieldsSeen: [...new Set(rec.packets.flatMap((p) => p.fields))].sort(),
    validationSeconds,
    landmarksDuringStatus,
    errors: rec.errors.map((e) => ({ code: e.code, message: e.message })),
    remoteHosts: [...new Set(rec.net.flatMap((n) => n.remote))].sort(),
    stop: rec.stop,
  };
}

// ---------- still: camera jitter ----------------------------------------------

export interface StillResult {
  units: 'mm' | 'input units';
  frames: number;
  p95RawShift: number;
  p95SmoothedShift: number;
  jitterSdX: number;
  jitterSdY: number;
  /** Fast wobble: smoothed position minus its own 1 s average, so slow head drift is not counted as camera jitter. */
  p95Jitter: number;
  /** Slow drift of the head itself during the minute (the 1 s average), 95th percentile. */
  p95Drift: number;
  /** Spec: anything below three times the jitter counts as still. */
  stillLimit: number;
  /** Spec goal: camera jitter under about 1 mm for 95% of the time (smoothed, as the product will use). */
  meetsGoal: boolean | null;
}

/** Centred moving average over +-halfMs, for samples sorted by time. */
export function movingAverage(t: number[], v: number[], halfMs: number): number[] {
  const out: number[] = [];
  let lo = 0, hi = 0, sum = 0;
  for (let i = 0; i < t.length; i++) {
    while (hi < t.length && t[hi]! <= t[i]! + halfMs) sum += v[hi++]!;
    while (t[lo]! < t[i]! - halfMs) sum -= v[lo++]!;
    out.push(sum / (hi - lo));
  }
  return out;
}

export function analyseStill(rec: Recording): StillResult | null {
  const w = cueWindows(rec, 'still')[0];
  if (!w) return null;
  const frames = landmarkFrames(rec).filter((f) => f.t >= w.start && f.t <= w.end);
  const track = computePoseTrack(frames);
  if (track.samples.length < 10) return null;
  const fx = new OneEuroFilter();
  const fy = new OneEuroFilter();
  const s = track.samples;
  const t = s.map((p) => p.t);
  const sx = s.map((p) => fx.filter(p.dx, p.t));
  const sy = s.map((p) => fy.filter(p.dy, p.t));
  const smooth = sx.map((x, i) => Math.hypot(x, sy[i]!));
  const slowX = movingAverage(t, s.map((p) => p.dx), 500);
  const slowY = movingAverage(t, s.map((p) => p.dy), 500);
  const sdX = standardDeviation(s.map((p, i) => p.dx - slowX[i]!));
  const sdY = standardDeviation(s.map((p, i) => p.dy - slowY[i]!));
  const p95Jitter = percentile(sx.map((x, i) => Math.hypot(x - slowX[i]!, sy[i]! - slowY[i]!)), 95);
  const p95Smooth = percentile(smooth, 95);
  return {
    p95Jitter,
    p95Drift: percentile(slowX.map((x, i) => Math.hypot(x, slowY[i]!)), 95),
    units: track.inMillimetres ? 'mm' : 'input units',
    frames: track.samples.length,
    p95RawShift: percentile(track.samples.map((s) => s.shift), 95),
    p95SmoothedShift: p95Smooth,
    jitterSdX: sdX,
    jitterSdY: sdY,
    stillLimit: 3 * Math.hypot(sdX, sdY),
    meetsGoal: track.inMillimetres ? p95Jitter < 1 : null,
  };
}

// ---------- move: known movement ----------------------------------------------

export interface MoveTrial { trial: number; expectedMm: number; measured: number | null; note?: string }

export function analyseMove(rec: Recording): { units: 'mm' | 'input units'; trials: MoveTrial[] } {
  const track = computePoseTrack(landmarkFrames(rec));
  const baselines = cueWindows(rec, 'baseline');
  const afters = cueWindows(rec, 'after');
  const settledPart = (w: Window) => {
    const from = Math.max(w.start, w.end - 2000);
    const s = track.samples.filter((p) => p.t >= from && p.t <= w.end);
    return s.length >= 5 ? { x: median(s.map((p) => p.dx)), y: median(s.map((p) => p.dy)) } : null;
  };
  const trials: MoveTrial[] = baselines.map((b) => {
    const trial = b.cue.trial ?? 0;
    const expectedMm = b.cue.stepMm ?? Number.NaN;
    const a = afters.find((x) => x.cue.trial === trial);
    if (!a) return { trial, expectedMm, measured: null, note: 'no after-window' };
    if (track.resets.some((r) => r >= b.start && r <= a.end)) {
      return { trial, expectedMm, measured: null, note: 'face points reset during trial' };
    }
    const p0 = settledPart(b), p1 = settledPart(a);
    if (!p0 || !p1) return { trial, expectedMm, measured: null, note: 'not enough face data' };
    return { trial, expectedMm, measured: Math.hypot(p1.x - p0.x, p1.y - p0.y) };
  });
  return { units: track.inMillimetres ? 'mm' : 'input units', trials };
}

export interface Separation {
  smallMean: number;
  largeMean: number;
  threshold: number;
  /** Share of trials put on the right side of the best threshold. */
  accuracy: number;
  smallSeen: number;
  largeSeen: number;
  total: number;
}

/**
 * Can two step sizes be told apart? Uses the best single threshold.
 * "Seen" means the measured step is at least half the expected step (proposed rule, to review).
 */
export function separateSteps(small: readonly MoveTrial[], large: readonly MoveTrial[]): Separation | null {
  const s = small.map((t) => t.measured).filter((m): m is number => m !== null);
  const l = large.map((t) => t.measured).filter((m): m is number => m !== null);
  if (s.length === 0 || l.length === 0) return null;
  const all = [...s, ...l].sort((a, b) => a - b);
  let best = { threshold: Number.NaN, accuracy: -1 };
  for (let i = 0; i <= all.length; i++) {
    const lo = i === 0 ? all[0]! - 1 : all[i - 1]!;
    const hi = i === all.length ? all.at(-1)! + 1 : all[i]!;
    const th = (lo + hi) / 2;
    const correct = s.filter((v) => v < th).length + l.filter((v) => v >= th).length;
    const acc = correct / all.length;
    if (acc > best.accuracy) best = { threshold: th, accuracy: acc };
  }
  const expS = small[0]?.expectedMm ?? Number.NaN;
  const expL = large[0]?.expectedMm ?? Number.NaN;
  return {
    smallMean: s.reduce((a, b) => a + b, 0) / s.length,
    largeMean: l.reduce((a, b) => a + b, 0) / l.length,
    threshold: best.threshold,
    accuracy: best.accuracy,
    smallSeen: s.filter((v) => v >= expS / 2).length,
    largeSeen: l.filter((v) => v >= expL / 2).length,
    total: s.length + l.length,
  };
}

// ---------- holds and early breaths -------------------------------------------

export interface HoldTrial {
  trial: number;
  result: HoldResult | { result: 'not_seen'; reason: 'camera' | 'no_breath_height' };
  breatheNowAtS?: number;
  /** For early-breath trials: was the breath marked near the "breathe now" cue? */
  markedNearCue?: boolean;
}

export interface HoldsResult {
  normalHeight: number | null;
  settleBreaths: number;
  trials: HoldTrial[];
}

/** Non-ok camera statuses (other than movement) covering more than 20% of the hold make it "not seen". */
function cameraUnclear(rec: Recording, start: number, end: number): boolean {
  let bad = 0, n = 0;
  for (let t = start; t <= end; t += 100) {
    const c = codeAt(rec, t);
    n++;
    if (c !== null && c !== 0 && c !== 12) bad++;
  }
  return n > 0 && bad / n > 0.2;
}

export function analyseHolds(rec: Recording, which: TraceName = 'chest'): HoldsResult {
  const trace = chestTrace(rec, which);
  const settle = cueWindows(rec, 'settle')[0];
  const nb = settle ? normalBreathHeight(trace.filter((s) => s.t >= settle.start && s.t <= settle.end)) : null;
  const trials: HoldTrial[] = cueWindows(rec, 'hold').map((w) => {
    const trial = w.cue.trial ?? 0;
    const holdMs = (w.cue.holdS ?? 0) * 1000;
    const end = w.start + holdMs;
    const at = w.cue.breatheNowAtS;
    if (!nb) return { trial, result: { result: 'not_seen', reason: 'no_breath_height' }, breatheNowAtS: at };
    if (cameraUnclear(rec, w.start, end)) return { trial, result: { result: 'not_seen', reason: 'camera' }, breatheNowAtS: at };
    const result = evaluateHold(trace, nb.height, w.start, end);
    const out: HoldTrial = { trial, result, breatheNowAtS: at };
    if (at !== undefined) {
      out.markedNearCue = result.result === 'breath'
        && result.breathAtMs >= at * 1000 - 500 && result.breathAtMs <= at * 1000 + 3000;
    }
    return out;
  });
  return { normalHeight: nb?.height ?? null, settleBreaths: nb?.breaths ?? 0, trials };
}

/**
 * Safety check for the hold rule: pretend holds while the person was breathing normally (settling time and the
 * rests after each release). Any "kept" here is a false keep. The goal is none.
 */
export function falseKeeps(rec: Recording, holdMs: number, which: TraceName = 'chest'): { tried: number; kept: number } | null {
  const trace = chestTrace(rec, which);
  const settle = cueWindows(rec, 'settle')[0];
  if (!settle) return null;
  const nb = normalBreathHeight(trace.filter((s) => s.t >= settle.start && s.t <= settle.end));
  if (!nb) return null;
  let tried = 0, kept = 0;
  for (const w of [settle, ...cueWindows(rec, 'release')]) {
    for (let s = w.start + 2000; s + holdMs + 2000 <= w.end; s += 1000) {
      tried++;
      if (evaluateHold(trace, nb.height, s, s + holdMs).result === 'kept') kept++;
    }
  }
  return { tried, kept };
}
