// Pure helpers for the results timeline (spec section 14: head movement, breath, speech and waiting).

/** A run of lines, inclusive. */
export interface LineSpan { start: number; end: number }

/**
 * Runs of `true` flags, joining runs separated by fewer than `joinLines` false lines and dropping
 * runs shorter than `minLines`. Used for talking, which Presage reports in short flickers.
 */
export function flagSpans(flags: readonly boolean[], minLines = 1, joinLines = 0): LineSpan[] {
  const raw: LineSpan[] = [];
  for (let i = 0; i < flags.length; i++) {
    if (!flags[i]) continue;
    const last = raw.at(-1);
    if (last && i - last.end - 1 <= joinLines) last.end = i;
    else raw.push({ start: i, end: i });
  }
  return raw.filter((s) => s.end - s.start + 1 >= minLines);
}

/**
 * The breath line for the timeline: values scaled to 0..1 by their own range, NaN kept as gaps.
 * Returns null when there are too few readings to draw.
 */
export function breathLine(values: readonly number[]): number[] | null {
  const ok = values.filter((v) => Number.isFinite(v));
  if (ok.length < values.length / 4 || ok.length < 8) return null;
  const lo = Math.min(...ok);
  const hi = Math.max(...ok);
  const range = hi - lo || 1;
  return values.map((v) => (Number.isFinite(v) ? (v - lo) / range : Number.NaN));
}

/**
 * Possible talking for the timeline: only unbroken runs of at least 1.5 s (gaps under 0.3 s joined).
 * Presage reports short bursts of talking while people are silent (up to 0.6 s in a silent live run,
 * 22 Dec), so shorter runs are dropped. Still a hint only: it can miss speech and can be wrong.
 */
export function talkSpans(flags: readonly boolean[], lineSeconds: number): LineSpan[] {
  return flagSpans(flags, Math.max(1, Math.ceil(1.5 / lineSeconds - 1e-9)), Math.max(0, Math.round(0.3 / lineSeconds)));
}

/** "Possible talking at 0:12, about 3 seconds" style words for one span. */
export function talkWords(span: LineSpan, lineSeconds: number, clock: (s: number) => string): string {
  const secs = Math.max(1, Math.round((span.end - span.start + 1) * lineSeconds));
  return `Possible talking at ${clock(span.start * lineSeconds)}, about ${secs} second${secs === 1 ? '' : 's'}`;
}
