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

type Density = (x: number, y: number) => number;

// ---------- seed pod: many small round details show ghosting well ----------------------

const SEEDS: { x: number; y: number }[] = (() => {
  const s = [{ x: 0, y: 0 }];
  for (let k = 0; k < 6; k++) s.push({ x: 24 * Math.cos((k * Math.PI) / 3), y: 24 * Math.sin((k * Math.PI) / 3) });
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6 + Math.PI / 12;
    s.push({ x: 46 * Math.cos(a), y: 46 * Math.sin(a) });
  }
  return s;
})();

const seedPod: Density = (x, y) => {
  const r = Math.hypot(x, y);
  if (r > 72) return 0;
  if (r > 68) return 1;
  for (const s of SEEDS) {
    const d = Math.hypot(x - s.x, y - s.y);
    if (d < 6.5) return d < 2.4 ? 0.95 : 0.08;
  }
  // A ring of small dots near the rim.
  if (r > 57 && r < 63) {
    const a = Math.atan2(y, x);
    const step = (2 * Math.PI) / 24;
    const na = Math.round(a / step) * step;
    if (Math.hypot(x - 60 * Math.cos(na), y - 60 * Math.sin(na)) < 2.2) return 0.9;
  }
  return 0.5 + 0.06 * Math.cos(18 * Math.atan2(y, x)) * (r / 72);
};

// ---------- pocket watch: fine teeth and hands show blur --------------------------------

function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax, vy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(px - ax - t * vx, py - ay - t * vy);
}

const HOUR_ANGLE = (-150 * Math.PI) / 180; // towards ten o'clock
const MINUTE_ANGLE = (-30 * Math.PI) / 180; // towards two o'clock

const pocketWatch: Density = (x, y) => {
  // Bow and crown above the case.
  const bow = Math.hypot(x, y + 94);
  if (bow > 8 && bow < 11.5) return 0.9;
  if (Math.abs(x) < 7 && y > -84 && y < -73) return 0.85;
  const r = Math.hypot(x, y);
  const a = Math.atan2(y, x);
  if (r > 74) return 0;
  if (r > 70) return Math.cos(60 * a) > 0 ? 0.95 : 0; // fine teeth
  if (r > 66) return 0.95;
  if (r < 4) return 1;
  if (segmentDistance(x, y, 0, 0, 34 * Math.cos(HOUR_ANGLE), 34 * Math.sin(HOUR_ANGLE)) < 2.6) return 0.95;
  if (segmentDistance(x, y, 0, 0, 54 * Math.cos(MINUTE_ANGLE), 54 * Math.sin(MINUTE_ANGLE)) < 1.5) return 0.95;
  const step = (2 * Math.PI) / 60;
  const k = Math.round(a / step);
  const off = Math.abs(a - k * step) * r;
  const hourMark = ((k % 5) + 5) % 5 === 0;
  if (hourMark && r > 50 && r < 63 && off < 1.6) return 0.9;
  if (r > 57 && r < 63 && off < 0.7) return 0.8;
  return 0.35;
};

// ---------- spiral shell: repeating curves show ripples ----------------------------------

const SPIRAL_A = 3;
const SPIRAL_B = 0.17;
// Two full turns keep the outer whorl inside about 74 mm of the centre.
const SPIRAL_TURNS = 2;

const spiralShell: Density = (x, y) => {
  const r = Math.hypot(x, y);
  if (r < SPIRAL_A) return 0.7;
  let phi = Math.atan2(y, x);
  if (phi < 0) phi += 2 * Math.PI;
  const theta = Math.log(r / SPIRAL_A) / SPIRAL_B;
  const t = (theta - phi) / (2 * Math.PI);
  if (t > SPIRAL_TURNS) return 0;
  const frac = t - Math.floor(t);
  if (frac < 0.1 || frac > 0.95) return 0.95;
  return 0.4 + 0.12 * Math.cos(40 * phi) * frac;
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
