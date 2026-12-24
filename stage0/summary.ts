import type { Summary } from './summaryTypes.ts';
export type { Summary } from './summaryTypes.ts';
import { median } from '../src/core/stats.ts';
import { type Recording } from './recording.ts';
import { validationName } from './wording.ts';
import { clockOf, codeAt, fraction, rateHz } from './analysis.ts';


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
