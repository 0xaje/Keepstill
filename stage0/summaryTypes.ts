import type { Clock } from './analysis.ts';
import type { Recording } from './recording.ts';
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
