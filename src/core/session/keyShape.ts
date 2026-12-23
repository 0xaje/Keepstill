// A loose check that copied text could be a Presage key, before it is saved.
// Presage does not publish a key format, so this only rejects text that clearly is not one
// (empty, spaces or line breaks inside, far too short or long). Presage itself decides if it is valid.

export type KeyShapeProblem = 'empty' | 'not_a_key';

export function keyShapeProblem(text: string): KeyShapeProblem | null {
  const t = text.trim();
  if (t.length === 0) return 'empty';
  if (t.length < 16 || t.length > 512) return 'not_a_key';
  if (!/^[\x21-\x7e]+$/.test(t)) return 'not_a_key';
  return null;
}
