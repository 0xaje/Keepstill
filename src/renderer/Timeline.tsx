import { GRID } from '../core/picture/objects.ts';
import { clockTime, waitingWords, type MarkedMoment } from '../core/session/rehearsal.ts';
import { bodyMomentWords } from '../core/session/body.ts';
import { breathLine } from '../core/session/timeline.ts';
import { SHOW_TALKING, findTalk, type PartView, type Attempt, movementWords } from './results.tsx';

/** Short label for a moment, for the timeline buttons and the table. */
function momentLabel(m: MarkedMoment, attempt: Attempt): string {
  return attempt.kind === 'body' ? bodyMomentWords(m.startLine, attempt.perHold, attempt.holdSeconds) : `${movementWords(m)} at ${clockTime(m.atSeconds)}`;
}

/**
 * The timeline (spec section 14): movement as triangles, waiting as hatching, talking as a dotted bar (hidden, see SHOW_TALKING)
 * and, for head scans, the breathing line. Colour is never the only sign. Pressing a triangle undoes
 * that moment, the same as the button in the list.
 */
export function Timeline({ view, attempt, undone, onToggle }: {
  view: PartView; attempt: Attempt; undone?: Set<number>; onToggle?: (i: number) => void;
}) {
  const marks = view.moments.map((m, i) => {
    const left = `${(m.startLine / GRID) * 100}%`;
    const off = undone?.has(i) ?? false;
    const label = `${momentLabel(m, attempt)}. ${off ? 'Put it back' : 'Undo this moment'}`;
    return onToggle
      ? <button key={i} type="button" className={`mark ${off ? 'off' : ''}`} style={{ left }} aria-label={label} aria-pressed={off} title={label} onClick={() => onToggle(i)}>▲</button>
      : <span key={i} className={`mark ${off ? 'off' : ''}`} style={{ left }} aria-hidden="true">▲</span>;
  });
  if (attempt.kind === 'body') {
    const holds = Math.round(GRID / attempt.perHold);
    return (
      <div className="timeline" role="group" aria-label="Timeline of the holds">
        {Array.from({ length: holds }, (_, h) => (
          <span key={h} className="hold" aria-hidden="true" style={{ left: `${(h / holds) * 100}%`, width: `${100 / holds - 2}%` }}>Hold {h + 1}</span>
        ))}
        {marks}
      </div>
    );
  }
  const n = view.result.poses.length || GRID;
  const breath = breathLine(view.result.breath ?? []);
  const talk = findTalk(view.result.talk ?? [], view.result.lineSeconds);
  return (
    <div className="timeline head" role="group" aria-label="Timeline of the part">
      <div className="track" aria-hidden="true" />
      {breath && (
        <svg className="breath" viewBox={`0 0 ${n} 10`} preserveAspectRatio="none" aria-hidden="true">
          <path d={breath.map((v, i) => (Number.isFinite(v) ? `${i === 0 || !Number.isFinite(breath[i - 1]!) ? 'M' : 'L'}${i} ${9 - v * 8}` : '')).join(' ')} />
        </svg>
      )}
      {talk.map((t, i) => (
        <span key={`t${i}`} className="talk" aria-hidden="true" style={{ left: `${(t.start / GRID) * 100}%`, width: `${((t.end - t.start + 1) / GRID) * 100}%` }} />
      ))}
      {view.result.waits.filter((w) => w.ms >= 300).map((w, i) => (
        <span key={`w${i}`} className="wait" aria-hidden="true" style={{ left: `${(w.atLine / GRID) * 100}%` }} title={waitingWords(w.ms) ?? ''} />
      ))}
      {marks}
      <span className="t0" aria-hidden="true">0:00</span>
      <span className="t1" aria-hidden="true">{clockTime(attempt.partSeconds)}</span>
    </div>
  );
}

/** What the timeline symbols mean (shown once under the timeline). */
export function Legend({ attempt, view }: { attempt: Attempt; view: PartView }) {
  const head = attempt.kind === 'head';
  return (
    <p className="legend quiet small">
      <span><span className="tri" aria-hidden="true">▲</span> {head ? 'movement' : 'chest movement'}</span>
      {head && breathLine(view.result.breath ?? []) && <span><span className="breath-key" aria-hidden="true" /> breathing</span>}
      {head && SHOW_TALKING && <span><span className="talk-key" aria-hidden="true" /> talking</span>}
      {head && <span><span className="hatch-key" aria-hidden="true" /> waiting</span>}
    </p>
  );
}

/** The timeline as a table (spec section 19: the timeline has a table view). */
