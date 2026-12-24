import { describe, expect, it } from 'vitest';
import { knockWav } from '../../stage0/noise.ts';
import { buildProtocol, MAX_HOLDS_PER_SESSION, protocolDurationMs, validateOptions } from '../../stage0/protocols.ts';
import { plainWords, validationName } from '../../stage0/wording.ts';
import { seeded } from '../helpers/simulated.ts';
import { base } from './fixtures.ts';

describe('protocols', () => {
  it('never asks for more than eight holds, or holds longer than 10 s', () => {
    expect(validateOptions('holds', { ...base, count: MAX_HOLDS_PER_SESSION + 1 })).toMatch(/1 to 8/);
    expect(validateOptions('holds', { ...base, holdS: 12 })).toMatch(/5, 8 or 10/);
    expect(validateOptions('holds', { ...base, holdS: 6 })).toMatch(/5, 8 or 10/);
    expect(validateOptions('holds', base)).toBeNull();
    expect(() => buildProtocol('holds', { ...base, count: 9 })).toThrow();
  });

  it('rests at least 20 seconds after every hold and settles for 35 s first', () => {
    const steps = buildProtocol('holds', base);
    expect(steps[1]).toMatchObject({ name: 'settle', durationMs: 35_000 });
    const holds = steps.filter((s) => s.name === 'hold');
    expect(holds).toHaveLength(8);
    steps.forEach((s, i) => {
      if (s.name === 'hold') expect(steps[i + 1]).toMatchObject({ name: 'release', durationMs: 20_000 });
    });
  });

  it('uses the breathe-out wording by default', () => {
    const steps = buildProtocol('holds', { ...base, count: 1 });
    expect(steps.slice(2, 5).map((s) => s.say)).toEqual(['Breathe in.', 'Breathe out.', 'Now hold.']);
  });

  it('places "breathe now" between 3 and 7 s of a 10 s hold', () => {
    const steps = buildProtocol('early', { ...base, count: 5 }, seeded(3));
    const cues = steps.filter((s) => s.name === 'breathe_now');
    expect(cues).toHaveLength(5);
    for (const c of cues) {
      expect(c.breatheNowAtS!).toBeGreaterThanOrEqual(3);
      expect(c.breatheNowAtS!).toBeLessThanOrEqual(7);
    }
    const holdPlusCue = steps.filter((s) => s.name === 'hold' || s.name === 'breathe_now').reduce((a, s) => a + s.durationMs, 0);
    expect(holdPlusCue).toBe(5 * 10_000);
  });

  it('builds move trials with the step size on every cue', () => {
    const steps = buildProtocol('move', { ...base, trials: 2, stepMm: 5 });
    expect(steps.filter((s) => s.name === 'move')).toHaveLength(2);
    expect(steps.every((s) => s.name === 'ready' || s.stepMm === 5)).toBe(true);
    expect(protocolDurationMs(steps)).toBe(5000 + 2 * 14_000);
  });
});

describe('wording', () => {
  it('uses the spec words and never blames', () => {
    expect(plainWords(1)).toBe('Move so I can see your face.');
    expect(plainWords(2)).toBe('Only one person in view, please.');
    expect(plainWords(13)).toBe('Move back a little.');
    expect(plainWords(99)).toMatch(/Unknown/);
    expect(validationName(17)).toBe('face_not_forward');
    for (let c = 0; c < 20; c++) expect(plainWords(c)).not.toMatch(/fail|too much|bad/i);
  });
});

describe('noise', () => {
  it('writes a valid WAV that starts silent and never passes the peak', () => {
    const wav = knockWav({ sampleRate: 8000, seconds: 5, peak: 0.35, rate: 4, fadeInSeconds: 3 });
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
    expect(wav.toString('ascii', 8, 12)).toBe('WAVE');
    expect(wav.readUInt32LE(40)).toBe(8000 * 5 * 2);
    expect(wav.readInt16LE(44)).toBe(0);
    let max = 0;
    for (let i = 44; i < wav.length; i += 2) max = Math.max(max, Math.abs(wav.readInt16LE(i)));
    expect(max).toBeLessThanOrEqual(Math.round(0.35 * 32767));
    // Rises over 3 s: the first half second is much quieter than later.
    let early = 0;
    for (let i = 44; i < 44 + 8000; i += 2) early = Math.max(early, Math.abs(wav.readInt16LE(i)));
    expect(early).toBeLessThan(max / 3);
  });
});
