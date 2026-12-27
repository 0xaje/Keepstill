import { MovementHelp } from './MovementHelp.tsx';
import { useMemo, useState } from 'react';
import { type Pose } from '../core/picture/engine.ts';
import { undoMoments } from '../core/picture/undo.ts';
import { clockTime, tooMuchWaiting, waitingWords } from '../core/session/rehearsal.ts';
import { bodyMomentWords } from '../core/session/body.ts';
import { talkWords } from '../core/session/timeline.ts';
import { type Pictures } from './pictures.ts';
import { findTalk, type Attempt, movementWords, sentenceFor } from './results.tsx';
import { describe, PictureFrame, PartPicker, SavePicture, DemoNote } from './PictureFrame.tsx';
import { DeleteResults } from './DeleteResults.tsx';
import { Timeline, Legend } from './Timeline.tsx';
import { TimelineTable } from './TimelineTable.tsx';

export function Explore({ attempt, pictures, canCompare, onTryAgain, onCompare, onLeave, onDeleteAll, onSoundOff, onShorter }: {
  attempt: Attempt; pictures: Pictures; canCompare: boolean;
  onTryAgain: () => void; onCompare: () => void; onLeave: () => void; onDeleteAll: () => void;
  /** Offered when movement may be hard to control. Null when it does not apply. */
  onSoundOff: (() => void) | null; onShorter: (() => void) | null;
}) {
  const [part, setPart] = useState(0);
  const [undone, setUndone] = useState<Set<number>>(new Set());
  const [shown, setShown] = useState<Float32Array>(attempt.parts[0]!.picture);
  const [busy, setBusy] = useState(false);
  const [table, setTable] = useState(false);
  const p = attempt.parts[part]!;
  const most = useMemo(() => new Map((p.moments.length > 3 ? p.order.slice(0, 3) : []).map((m, rank) => [m, rank])), [p]);

  const pickPart = (i: number) => { if (i !== part) { setPart(i); setUndone(new Set()); setShown(attempt.parts[i]!.picture); } };

  const toggle = async (i: number) => {
    const next = new Set(undone);
    if (next.has(i)) next.delete(i); else next.add(i);
    setUndone(next);
    if (next.size === 0) { setShown(p.picture); return; }
    setBusy(true);
    const poses: Pose[] = undoMoments(p.result.poses, [...next].map((k) => p.moments[k]!));
    setShown(await pictures.build(attempt.object, poses));
    setBusy(false);
  };

  const undoneWords = undone.size === 0 ? '' : ` Showing it without ${undone.size === 1 ? 'one movement' : `${undone.size} movements`}.`;
  const waiting = waitingWords(p.result.waitingMs);
  const talkSpans = attempt.kind === 'head' ? findTalk(p.result.talk ?? [], p.result.lineSeconds) : [];

  return (
    <main className="screen results explore">
      <div className="explore-picture">
        {attempt.demo && <DemoNote />}
        <PartPicker count={attempt.parts.length} value={part} disabled={busy} onChange={pickPart} />
        <PictureFrame data={shown} scale={attempt.scale} label={`${describe(attempt, p)}${undoneWords}`} />
        <p className="sentence" aria-live="polite">{sentenceFor(p, attempt)}{undoneWords}</p>
        {busy && <p className="quiet small" role="status">Rebuilding the picture.</p>}
      </div>

      <section className="explore-side" aria-labelledby="tl-title">
        <h2 id="tl-title">What happened</h2>
        <Timeline view={p} attempt={attempt} undone={undone} onToggle={busy ? undefined : (i) => void toggle(i)} />
        <Legend attempt={attempt} view={p} />
        <button type="button" className="link" aria-expanded={table} onClick={() => setTable(!table)}>{table ? 'Hide the table' : 'Show as a table'}</button>
        {table && <TimelineTable view={p} attempt={attempt} undone={undone} />}
        {p.moments.length === 0 ? (
          <p>{attempt.kind === 'body' ? 'No chest movement reached the marking threshold.' : 'No movements found in this part.'}</p>
        ) : (
          <ol className="moments">
            {p.moments.map((m, i) => (
              <li key={i} className={undone.has(i) ? 'undone' : ''}>
                <span className="when">{attempt.kind === 'body' ? `H${Math.floor(m.startLine / attempt.perHold) + 1}` : clockTime(m.atSeconds)}</span>
                <span className="what">
                  {attempt.kind === 'body'
                    ? <><span aria-hidden="true" className="tri">∿</span> {bodyMomentWords(m.startLine, attempt.perHold, attempt.holdSeconds)}</>
                    : <><span aria-hidden="true" className="tri">▲</span> {movementWords(m)}{m.lasting ? ', with a lasting shift' : ''}</>}
                  {most.has(i) && <span className="most"> · {most.get(i) === 0 ? 'changed the picture most' : 'one of the bigger changes'}</span>}
                </span>
                <button type="button" onClick={() => void toggle(i)} disabled={busy}>
                  {undone.has(i) ? 'Put it back' : 'Undo this moment'}
                </button>
              </li>
            ))}
          </ol>
        )}
        {talkSpans.length > 0 && (
          <p className="quiet"><span aria-hidden="true" className="talk-key" /> {talkSpans.map((t) => talkWords(t, p.result.lineSeconds, clockTime)).join('; ')}. Talking is a hint only: Presage can miss it or mark it wrongly. Only movement changes the picture.</p>
        )}
        {waiting && <p className="quiet"><span aria-hidden="true" className="hatch-key" /> {waiting} while the camera could not see you.</p>}
        {tooMuchWaiting(p.result) && <p className="quiet">There wasn't enough clear camera time to compare fairly.</p>}
        <p className="quiet small">Undo shows the same scan without that movement. It is true in this practice picture only.</p>
        <MovementHelp attempt={attempt} onShorter={onShorter} onSoundOff={onSoundOff} />

        <div className="actions">
          <button type="button" className="primary" onClick={onTryAgain}>Try again</button>
          {canCompare && <button type="button" onClick={onCompare}>Compare</button>}
          <SavePicture key={part + '-' + [...undone].join()} attempt={attempt} p={p} shown={shown} removed={undone.size} busy={busy} />
          <button type="button" onClick={onLeave}>Leave</button>
        </div>
        <DeleteResults onDeleteAll={onDeleteAll} />
      </section>
    </main>
  );
}
