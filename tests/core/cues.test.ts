import { describe, expect, it } from 'vitest';
import { aboutMm, clockTime, compareWords, cueWords, PartCues, secondsWords, waitingWords } from '../../src/core/session/rehearsal.ts';

describe('PartCues', () => {
  it('warns, then says keep still, then halfway, once each', () => {
    const c = new PartCues();
    expect(c.update('warning', 0, 'seeing')).toEqual(['sound_warning']);
    expect(c.update('warning', 0, 'seeing')).toEqual([]);
    expect(c.update('scanning', 0, 'seeing')).toEqual(['keep_still']);
    expect(c.update('scanning', 0.3, 'seeing')).toEqual([]);
    expect(c.update('scanning', 0.5, 'seeing')).toEqual(['halfway']);
    expect(c.update('scanning', 0.8, 'seeing')).toEqual([]);
  });
  it('says waiting once per spell, and lost once', () => {
    const c = new PartCues();
    c.update('scanning', 0, 'seeing');
    expect(c.update('scanning', 0.1, 'gap')).toEqual([]);
    expect(c.update('scanning', 0.1, 'waiting')).toEqual(['waiting']);
    expect(c.update('scanning', 0.1, 'waiting')).toEqual([]);
    expect(c.update('scanning', 0.1, 'lost')).toEqual(['lost']);
    expect(c.update('scanning', 0.1, 'lost')).toEqual([]);
    expect(c.update('scanning', 0.1, 'seeing')).toEqual(['seeing_again']);
    expect(c.update('scanning', 0.1, 'waiting')).toEqual(['waiting']);
  });
  it('does not say halfway while waiting', () => {
    const c = new PartCues();
    c.update('scanning', 0, 'seeing');
    c.update('scanning', 0.5, 'waiting');
    expect(c.update('scanning', 0.5, 'waiting')).toEqual([]);
    expect(c.update('scanning', 0.5, 'seeing')).toEqual(['seeing_again', 'halfway']);
  });
});

describe('words', () => {
  it('says part lengths in words', () => {
    expect(secondsWords(45)).toBe('forty-five seconds');
    expect(secondsWords(60)).toBe('one minute');
    expect(secondsWords(75)).toBe('seventy-five seconds');
    expect(cueWords('keep_still', 45)).toBe('Keep still. This part lasts forty-five seconds.');
  });
  it('never uses judging words', () => {
    const all = (['sound_warning', 'keep_still', 'halfway', 'waiting', 'seeing_again', 'lost'] as const).map((c) => cueWords(c, 45)).join(' ');
    expect(all).not.toMatch(/good job|fail|perfect|ready|great|well done/i);
  });
  it('formats times and distances', () => {
    expect(clockTime(22.7)).toBe('0:22');
    expect(clockTime(75)).toBe('1:15');
    expect(aboutMm(3.4)).toBe('about 3 mm');
    expect(aboutMm(0.6)).toBe('less than 1 mm');
    expect(waitingWords(400)).toBeNull();
    expect(waitingWords(6200)).toBe('Paused for 6 seconds');
    expect(waitingWords(1000)).toBe('Paused for 1 second');
  });
  it('compares without claiming cause', () => {
    expect(compareWords(3, 1)).toBe('One movement this time, three movements before.');
    expect(compareWords(2, 2)).toBe('Both pictures had two movements.');
  });
});
