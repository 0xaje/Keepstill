// Stage 0 recording format: one JSON object per line (JSONL).
// Holds face points and the chest trace of a real person, so recordings stay in
// recordings/ (git-ignored) and are never committed. No video is ever written.
// All times are microseconds. SDK sample times are "since epoch" per the SDK types.

export type TestName = 'free' | 'still' | 'move' | 'holds' | 'early';

export interface MetaLine {
  k: 'meta';
  sdkVersion: string;
  test: TestName;
  requestedMetrics: string[];
  telemetry: false;
  startedAtUs: number;
  args: Record<string, string | number | boolean>;
  /** SIMULATED is set on fixtures made by code, never on live recordings. */
  simulated?: true;
}
export interface CueLine { k: 'cue'; t: number; name: string; trial?: number; stepMm?: number; holdS?: number; breatheNowAtS?: number }
export interface LandmarkLine { k: 'lm'; t: number; stable: boolean; reset: boolean; xy: number[] }
/** 'chest' is Presage's upper (chest) trace, 'abd' its lower (belly) trace. */
export interface TraceLine { k: 'chest' | 'abd'; t: number; v: number; stable: boolean }
export interface RateLine { k: 'rate'; t: number; v: number; stable: boolean; confidence: number }
export interface ValidationLine { k: 'val'; t: number; rx: number; code: number; hint: string }
export interface PacketLine { k: 'pkt'; rx: number; ts: number; fields: string[]; overlapped: number }
export interface StatusLine { k: 'status'; rx: number; status: number }
export interface ErrorLine { k: 'err'; rx: number; code: number; message: string; retryable: boolean }
export interface NetLine { k: 'net'; rx: number; remote: string[] }
export interface StopLine { k: 'stop'; rx: number; reason: string; soundOffMs: number; sensingStoppedMs: number | null; destroyedMs: number | null }

export type Line =
  | MetaLine | CueLine | LandmarkLine | TraceLine | RateLine | ValidationLine
  | PacketLine | StatusLine | ErrorLine | NetLine | StopLine;

export interface Recording {
  meta: MetaLine;
  cues: CueLine[];
  landmarks: LandmarkLine[];
  chest: TraceLine[];
  /** Belly trace (ABDOMEN_BREATHING). Empty in recordings made before 22 Dec 2026. */
  abdomen: TraceLine[];
  rate: RateLine[];
  validation: ValidationLine[];
  packets: PacketLine[];
  statuses: StatusLine[];
  errors: ErrorLine[];
  net: NetLine[];
  stop: StopLine | null;
  /** Lines that could not be read. */
  badLines: number;
}

/** Parse a recording. Samples are sorted by time and duplicates (same time) dropped. */
export function parseRecording(text: string): Recording {
  const rec: Omit<Recording, 'meta'> & { meta: MetaLine | null } = {
    meta: null, cues: [], landmarks: [], chest: [], abdomen: [], rate: [], validation: [],
    packets: [], statuses: [], errors: [], net: [], stop: null, badLines: 0,
  };
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    let line: Line;
    try {
      line = JSON.parse(raw) as Line;
    } catch {
      rec.badLines++;
      continue;
    }
    switch (line.k) {
      case 'meta': rec.meta = line; break;
      case 'cue': rec.cues.push(line); break;
      case 'lm': rec.landmarks.push(line); break;
      case 'chest': rec.chest.push(line); break;
      case 'abd': rec.abdomen.push(line); break;
      case 'rate': rec.rate.push(line); break;
      case 'val': rec.validation.push(line); break;
      case 'pkt': rec.packets.push(line); break;
      case 'status': rec.statuses.push(line); break;
      case 'err': rec.errors.push(line); break;
      case 'net': rec.net.push(line); break;
      case 'stop': rec.stop = line; break;
      default: rec.badLines++;
    }
  }
  if (!rec.meta) throw new Error('Recording has no meta line, so it cannot be analysed.');
  const byTime = <T extends { t: number }>(xs: T[]): T[] => {
    xs.sort((a, b) => a.t - b.t);
    return xs.filter((x, i) => i === 0 || x.t !== xs[i - 1]!.t);
  };
  rec.landmarks = byTime(rec.landmarks);
  rec.chest = byTime(rec.chest);
  rec.abdomen = byTime(rec.abdomen);
  rec.rate = byTime(rec.rate);
  rec.cues.sort((a, b) => a.t - b.t);
  return rec as Recording;
}

/** Shorten a number to 6 significant digits to keep files small without losing sub-pixel detail. */
export function compact(n: number): number {
  return Number.isFinite(n) ? Number(n.toPrecision(6)) : n;
}
