import { describe, expect, it } from 'vitest';
import { keyShapeProblem } from '../../src/core/session/keyShape.ts';

describe('keyShapeProblem', () => {
  it('accepts a long single word of printable characters', () => {
    expect(keyShapeProblem('  abcDEF0123456789-_xyz  ')).toBeNull();
  });
  it('rejects an empty clipboard', () => {
    expect(keyShapeProblem('')).toBe('empty');
    expect(keyShapeProblem('   \n')).toBe('empty');
  });
  it('rejects ordinary copied text', () => {
    expect(keyShapeProblem('hello')).toBe('not_a_key');
    expect(keyShapeProblem('this is a sentence someone copied')).toBe('not_a_key');
    expect(keyShapeProblem('abcdefghijklmnop\nqrstuvwxyz')).toBe('not_a_key');
    expect(keyShapeProblem('x'.repeat(600))).toBe('not_a_key');
  });
});
