// Whether the scan can run, from data freshness and the camera's quality code (spec section 10,
// "Status during a scan"). No Electron, React or Presage imports.

import { plainWords } from './wording.ts';

export type SignalState = 'seeing' | 'gap' | 'waiting' | 'lost';

export interface StatusOptions {
  /** Data older than this is not fresh: the line holds (brief gap), ms. Face points arrive about every 33 ms. */
  freshMs: number;
  /** Data older than this means waiting, ms. */
  gapMs: number;
  /** Waiting longer than this is "lost", ms. */
  lostMs: number;
}

export const DEFAULT_STATUS: StatusOptions = { freshMs: 150, gapMs: 300, lostMs: 20_000 };

/** Codes that do not stop a scan. 0 ok; 12 excessive motion is part of the picture, not an error. */
const RUNNING_CODES = new Set([0, 12]);

export interface SignalStatus {
  state: SignalState;
  /** True only while the scan may collect lines. */
  running: boolean;
  /** One plain sentence for the person. */
  words: string;
}

export class StatusTracker {
  private lastDataMs: number | null = null;
  private code: number | null = null;
  private waitingSince: number | null = null;

  constructor(private readonly options: StatusOptions = DEFAULT_STATUS) {}

  /** Fresh signal data arrived (a pose for head pictures, a chest sample for body pictures). */
  data(nowMs: number): void {
    this.lastDataMs = nowMs;
  }

  quality(code: number): void {
    this.code = code;
  }

  /** Start counting afresh, for example at the start of a picture. */
  reset(): void {
    this.lastDataMs = null;
    this.code = null;
    this.waitingSince = null;
  }

  at(nowMs: number): SignalStatus {
    const codeOk = this.code === null || RUNNING_CODES.has(this.code);
    const age = this.lastDataMs === null ? Infinity : nowMs - this.lastDataMs;
    if (codeOk && age <= this.options.freshMs) {
      this.waitingSince = null;
      return { state: 'seeing', running: true, words: 'Seeing you.' };
    }
    if (codeOk && age <= this.options.gapMs) {
      this.waitingSince = null;
      return { state: 'gap', running: false, words: 'Seeing you.' };
    }
    this.waitingSince ??= nowMs;
    const words = !codeOk ? plainWords(this.code!)
      : this.lastDataMs === null ? 'Waiting for the camera.'
      : 'Move so I can see your face.';
    if (nowMs - this.waitingSince > this.options.lostMs) return { state: 'lost', running: false, words };
    return { state: 'waiting', running: false, words };
  }
}
