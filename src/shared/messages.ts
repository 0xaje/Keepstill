// Messages between the sensing process, the main process and the interface.
// Types only. Raw face points and the Presage key never appear in any of these.

/** Interface or main -> sensing process. */
export type SensingCommand =
  | { k: 'start' }
  /** Take a new head reference from the next second of frames. */
  | { k: 'rebase' };

/** Sensing process -> main -> interface. Times: `t` is the SDK sample time (ms), `rx` the arrival time (ms). */
export type SensingEvent =
  | { k: 'ready'; sdkVersion: string; cameras: number }
  | { k: 'running' }
  | { k: 'pose'; t: number; rx: number; dxMm: number; dyMm: number; tiltDeg: number; inMm: boolean }
  /** Presage started or stopped repeating the same face points (the face is not really seen while true). */
  | { k: 'frozen'; rx: number; frozen: boolean }
  /** Head reference being gathered (the person should stay still for a second). */
  | { k: 'referencing'; rx: number }
  | { k: 'chest'; t: number; rx: number; v: number; stable: boolean }
  | { k: 'rate'; t: number; rx: number; perMin: number; stable: boolean }
  /** Presage TALKING: speech seen on the face. Shown on the timeline only. */
  | { k: 'talking'; t: number; rx: number; detected: boolean; stable: boolean }
  | { k: 'talking_available'; available: boolean }
  | { k: 'quality'; rx: number; code: number }
  | { k: 'error'; code: number; message: string; retryable: boolean };

/** Main -> interface, about the sensing process itself. */
export type SensingState =
  | { state: 'starting' }
  | { state: 'running' }
  /** Ended. `ms` is how long the process took to end after Stop. */
  | { state: 'stopped'; reason: 'stop' | 'crash' | 'no_key' | 'error' | 'sleep'; ms?: number; detail?: string };

/** The bridge the interface sees, as window.keepstill. */
/** Body-scan timing notes, saved only by the test switch (KEEPSTILL_RECORD=1). Numbers only. */
export type HoldNote =
  | { k: 'now_hold'; part: number; hold: number; wall: number }
  | { k: 'hold_read'; part: number; hold: number; startWall: number; endWall: number; fromT: number; toT: number;
      seen: boolean; samples: number; maxDyMm: number; normalHeight: number }
  /**
   * What the results screen showed for one part, for the hand check. Flat number lists:
   * poses = [dxMm, dyMm, tiltDeg, stretch] per line; moments = [startLine, endLine, atSeconds, sizeMm, tiltDeg] each.
   */
  | { k: 'result'; body: boolean; part: number; lineSeconds: number; waitingMs: number; scanningMs: number;
      shiftLimitMm: number; tiltLimitDeg: number; stretchLimit: number; poses: number[]; moments: number[]; order: number[] };

/** Where the Presage key comes from. The interface never sees the key itself. */
export interface KeyStatus {
  source: 'saved' | 'env' | 'none';
  /** A saved key file exists but could not be opened (for example after a Windows or app change). */
  unreadable?: boolean;
  /** False when Windows secure storage is not available. */
  canSave: boolean;
}

export type KeySaveResult = { ok: true } | { ok: false; problem: 'empty' | 'not_a_key' | 'no_secure_storage' };

/** Settings kept on this computer until reset (spec section 16). */
export interface Settings {
  largerText: boolean;
  extraTime: boolean;
  voiceOn: boolean;
  soundMode: 'full' | 'soft' | 'silent';
  volume: number;
  /** Contact sheet: keep finished pictures on this computer. Off by default. */
  keepPictures: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  largerText: false, extraTime: false, voiceOn: true, soundMode: 'soft', volume: 30, keepPictures: false,
};

export interface SavedPictureMeta { object: string; kind: 'head' | 'body'; moments: number; demo: boolean }
export interface SavedPicture extends SavedPictureMeta { id: string; savedAt: string; png: string }

export interface KeepstillBridge {
  getSettings(): Promise<Settings>;
  setSettings(s: Settings): Promise<Settings>;
  /** Removes saved pictures and settings. */
  deleteEverything(): Promise<Settings>;
  keepPicture(meta: SavedPictureMeta, png: Uint8Array): Promise<boolean>;
  listPictures(): Promise<SavedPicture[]>;
  /** Asks where to save, then writes the PNG there. */
  savePictureAs(png: Uint8Array): Promise<boolean>;
  keyStatus(): Promise<KeyStatus>;
  /** Main reads the key from the clipboard, saves it encrypted and clears the clipboard. */
  saveKeyFromClipboard(): Promise<KeySaveResult>;
  removeKey(): Promise<KeyStatus>;
  /** Test switch only: main ignores it unless KEEPSTILL_RECORD=1. */
  note(n: HoldNote): void;
  start(): Promise<void>;
  stop(): Promise<void>;
  rebase(): void;
  onEvent(listener: (e: SensingEvent) => void): () => void;
  onState(listener: (s: SensingState) => void): () => void;
}
