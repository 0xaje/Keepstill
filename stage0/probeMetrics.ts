import { compact } from './recording.ts';
import { Messages } from './probeSdk.ts';
import { write, nowUs } from './probeFile.ts';

// ---------- live counters for the status line -----------------------------------

export const live = {
  lmFrames: 0, chestSamples: 0, chestStable: 0, rateSamples: 0, lastCode: -1, lastHint: '',
  status: -1, pointsPerFrame: 0, lastDelayMs: Number.NaN, lastRate: Number.NaN,
};
const lastTs = { lm: 0, chest: 0, abd: 0, rate: 0 };

function toNum(x: unknown): number {
  if (typeof x === 'number') return x;
  if (x && typeof (x as { toNumber?: () => number }).toNumber === 'function') return (x as { toNumber: () => number }).toNumber();
  return Number(x ?? 0);
}

export function onMetrics(buf: Buffer, timestampUs: number): void {
  const rx = nowUs();
  const m = Messages.decodeMetrics(buf);
  const fields: string[] = [];
  let overlapped = 0;

  const landmarks = m.face?.landmarks ?? [];
  if (landmarks.length) fields.push('face.landmarks');
  for (const l of landmarks) {
    const t = toNum(l.timestamp);
    if (t <= lastTs.lm) { overlapped++; continue; }
    lastTs.lm = t;
    const xy: number[] = [];
    for (const p of l.value ?? []) xy.push(compact(p.x ?? Number.NaN), compact(p.y ?? Number.NaN));
    live.lmFrames++;
    live.pointsPerFrame = xy.length / 2;
    write({ k: 'lm', t, stable: !!l.stable, reset: !!l.reset, xy });
  }

  const chest = m.breathing?.upperTrace ?? [];
  if (chest.length) fields.push('breathing.upperTrace');
  for (const c of chest) {
    const t = toNum(c.timestamp);
    if (t <= lastTs.chest) { overlapped++; continue; }
    lastTs.chest = t;
    live.chestSamples++;
    if (c.stable) live.chestStable++;
    write({ k: 'chest', t, v: compact(c.value ?? Number.NaN), stable: !!c.stable });
  }

  const belly = m.breathing?.lowerTrace ?? [];
  if (belly.length) fields.push('breathing.lowerTrace');
  for (const c of belly) {
    const t = toNum(c.timestamp);
    if (t <= lastTs.abd) { overlapped++; continue; }
    lastTs.abd = t;
    write({ k: 'abd', t, v: compact(c.value ?? Number.NaN), stable: !!c.stable });
  }

  const rate = m.breathing?.rate ?? [];
  if (rate.length) fields.push('breathing.rate');
  for (const r of rate) {
    const t = toNum(r.timestamp);
    if (t <= lastTs.rate) { overlapped++; continue; }
    lastTs.rate = t;
    live.rateSamples++;
    live.lastRate = r.value ?? Number.NaN;
    write({ k: 'rate', t, v: compact(r.value ?? Number.NaN), stable: !!r.stable, confidence: compact(r.confidence ?? Number.NaN) });
  }

  // Record any other non-empty field so we can disclose exactly what the SDK sends.
  const groups = { breathing: m.breathing, face: m.face, cardio: m.cardio, micromotion: m.micromotion, eda: m.eda } as Record<string, unknown>;
  for (const [group, value] of Object.entries(groups)) {
    if (!value || typeof value !== 'object') continue;
    for (const [field, v] of Object.entries(value as Record<string, unknown>)) {
      const name = `${group}.${field}`;
      if (Array.isArray(v) && v.length > 0 && !fields.includes(name)) fields.push(name);
    }
  }

  live.lastDelayMs = (rx - timestampUs) / 1000;
  write({ k: 'pkt', rx, ts: timestampUs, fields, overlapped });
}
