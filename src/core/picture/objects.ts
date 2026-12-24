import { type Density, seedPod, pocketWatch, spiralShell } from './densities.ts';

// Hidden objects: original drawings made in code (SPEC section 11).
// None resembles a body part, so nobody can mistake a result for a medical image.
// Coordinates are millimetres, origin at the centre of the field, y pointing down.

export const GRID = 256;

export const FIELD_MM = 240;

export const MM_PER_PIXEL = FIELD_MM / GRID;

export type ObjectName = 'seed_pod' | 'pocket_watch' | 'spiral_shell';

export const OBJECT_NAMES: readonly ObjectName[] = ['seed_pod', 'pocket_watch', 'spiral_shell'];

export const OBJECT_LABELS: Record<ObjectName, string> = {
  seed_pod: 'Seed pod',
  pocket_watch: 'Pocket watch',
  spiral_shell: 'Spiral shell',
};

const DENSITIES: Record<ObjectName, Density> = {
  seed_pod: seedPod,
  pocket_watch: pocketWatch,
  spiral_shell: spiralShell,
};

/**
 * Draw an object on the 256 by 256 grid (240 mm), tilted and stretched.
 * `stretch` scales height about the centre (1 + stretch), as breathing would.
 * Shifts are applied in the frequency domain by the engine, so they are not drawn here.
 * Each pixel averages a 2 by 2 sample to keep edges smooth.
 */
export function drawObject(name: ObjectName, tiltDeg = 0, stretch = 0, out = new Float64Array(GRID * GRID)): Float64Array {
  const density = DENSITIES[name];
  const th = (-tiltDeg * Math.PI) / 180;
  const cos = Math.cos(th), sin = Math.sin(th);
  const sy = 1 / (1 + stretch);
  const half = GRID / 2;
  const offsets = [-0.25, 0.25];
  for (let row = 0; row < GRID; row++) {
    for (let col = 0; col < GRID; col++) {
      let sum = 0;
      for (const oy of offsets) {
        for (const ox of offsets) {
          const X = (col - half + ox) * MM_PER_PIXEL;
          const Y = (row - half + oy) * MM_PER_PIXEL * sy;
          sum += density(cos * X - sin * Y, sin * X + cos * Y);
        }
      }
      out[row * GRID + col] = sum / 4;
    }
  }
  return out;
}
