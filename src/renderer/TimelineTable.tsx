import { clockTime, waitingWords } from '../core/session/rehearsal.ts';
import { bodyMomentWords } from '../core/session/body.ts';
import { talkWords } from '../core/session/timeline.ts';
import { findTalk, type PartView, type Attempt, movementWords } from './results.tsx';

export function TimelineTable({ view, attempt, undone }: { view: PartView; attempt: Attempt; undone: Set<number> }) {
  const rank = new Map(view.order.map((m, r) => [m, r + 1]));
  const ls = view.result.lineSeconds;
  const rows: { at: number; when: string; what: string; effect: string }[] = view.moments.map((m, i) => ({
    at: m.startLine,
    when: attempt.kind === 'body' ? `Hold ${Math.floor(m.startLine / attempt.perHold) + 1}` : clockTime(m.atSeconds),
    what: `${attempt.kind === 'body' ? bodyMomentWords(m.startLine, attempt.perHold, attempt.holdSeconds) : movementWords(m)}${undone.has(i) ? ' (undone)' : ''}`,
    effect: view.moments.length > 1 ? `${rank.get(i)} of ${view.moments.length}` : 'Only movement',
  }));
  if (attempt.kind === 'head') {
    for (const w of view.result.waits.filter((x) => x.ms >= 300)) {
      rows.push({ at: w.atLine, when: clockTime(w.atLine * ls), what: `${waitingWords(w.ms) ?? 'Paused'} while the camera could not see you`, effect: 'None' });
    }
    for (const t of findTalk(view.result.talk ?? [], view.result.lineSeconds)) {
      rows.push({ at: t.start, when: clockTime(t.start * ls), what: talkWords(t, ls, clockTime), effect: 'None (talking does not change the picture)' });
    }
  }
  rows.sort((a, b) => a.at - b.at);
  return (
    <table className="tl-table">
      <caption className="sr-only">Everything on the timeline, in time order</caption>
      <thead><tr><th scope="col">When</th><th scope="col">What</th><th scope="col">Changed the picture</th></tr></thead>
      <tbody>
        {rows.length === 0
          ? <tr><td colSpan={3}>Nothing to show.</td></tr>
          : rows.map((r, i) => <tr key={i}><td>{r.when}</td><td>{r.what}</td><td>{r.effect}</td></tr>)}
      </tbody>
    </table>
  );
}

// ---------- Compare -----------------------------------------------------------------------
