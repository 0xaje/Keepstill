import { describe, expect, it } from 'vitest';
import { drawObject, GRID, MM_PER_PIXEL, OBJECT_NAMES } from '../../src/core/picture/objects.ts';
import { maxAbsDiff } from './fixtures.ts';

describe('hidden objects', () => {
  it('are three different original drawings that stay inside the field', () => {
    const pics = OBJECT_NAMES.map((name) => drawObject(name));
    for (const p of pics) {
      let sum = 0, edge = 0, min = Infinity, max = -Infinity;
      for (let i = 0; i < p.length; i++) {
        min = Math.min(min, p[i]!);
        max = Math.max(max, p[i]!);
        sum += p[i]!;
        const r = Math.floor(i / GRID), c = i % GRID;
        if (r < 8 || r > GRID - 9 || c < 8 || c > GRID - 9) edge += p[i]!;
      }
      expect(min).toBeGreaterThanOrEqual(0);
      expect(max).toBeLessThanOrEqual(1);
      expect(sum).toBeGreaterThan(1000);
      // A clear margin, so shifts of a few mm never wrap around the edge.
      expect(edge).toBe(0);
    }
    expect(maxAbsDiff(pics[0]!, pics[1]!)).toBeGreaterThan(0.5);
    expect(maxAbsDiff(pics[1]!, pics[2]!)).toBeGreaterThan(0.5);
  });

  it('turns clockwise for positive tilt and grows taller with stretch', () => {
    // The watch's crown is straight up; tilted 90 degrees clockwise it points right.
    const upright = drawObject('pocket_watch');
    const turned = drawObject('pocket_watch', 90);
    const crownUp = upright[(GRID / 2 - Math.round(78 / MM_PER_PIXEL)) * GRID + GRID / 2]!;
    const crownRight = turned[(GRID / 2) * GRID + GRID / 2 + Math.round(78 / MM_PER_PIXEL)]!;
    expect(crownUp).toBeGreaterThan(0.5);
    expect(crownRight).toBeGreaterThan(0.5);
    const tall = drawObject('seed_pod', 0, 0.05);
    const rowJustOutside = GRID / 2 - Math.round(74 / MM_PER_PIXEL);
    expect(upright.length).toBe(tall.length);
    expect(drawObject('seed_pod')[rowJustOutside * GRID + GRID / 2]).toBe(0);
    expect(tall[rowJustOutside * GRID + GRID / 2]).toBeGreaterThan(0.5);
  });
});
