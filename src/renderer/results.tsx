// Reveal, Explore (timeline and undo) and Compare (spec sections 5, 11 and 14).

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Pose } from '../core/picture/engine.ts';
import { GRID, OBJECT_LABELS, type ObjectName } from '../core/picture/objects.ts';
import { undoMoments } from '../core/picture/undo.ts';
import { movedOften, MOVED_OFTEN_WORDS,
  aboutMm, clockTime, compareWords, resultSentence, tooMuchWaiting, waitingWords,
  type MarkedMoment,
} from '../core/session/rehearsal.ts';
import { bodyMomentWords, bodySentence } from '../core/session/body.ts';
import { breathLine, flagSpans, talkSpans, talkWords } from '../core/session/timeline.ts';

/**
 * Talking is not shown (decision 23 Dec): on a silent live run Presage TALKING reported talking for most of
 * the scan, so showing it would tell people they talked when they did not. It is still recorded by the test
 * switch for study. Set to true only if it is proven reliable.
 */
const SHOW_TALKING = false;
const findTalk = (flags: readonly boolean[], ls: number) => (SHOW_TALKING ? talkSpans(flags, ls) : []);
import { drawPicture, picturePng, type Pictures } from './pictures.ts';
import type { PartResult } from './rehearsal.ts';

export interface PartView {
  result: PartResult;
  picture: Float32Array;
  /** Moments in time order. */
  moments: MarkedMoment[];
  /** Indices into `moments`, largest effect first. */
  order: number[];
}

export interface Attempt {
  number: number;
  object: ObjectName;
  kind: 'head' | 'body';
  /** Head scans: seconds in each part. */
  partSeconds: number;
  /** Body scans: lines in each hold and seconds in each hold. */
  perHold: number;
  holdSeconds: number;
  scale: number;
  parts: PartView[];
  /** The no-camera demo: SIMULATED movement, not the person's. */
  demo?: boolean;
}

export async function analyse(
  pictures: Pictures,
  object: ObjectName,
  results: PartResult[],
  markFor: (r: PartResult) => MarkedMoment[],
): Promise<PartView[]> {
  const out: PartView[] = [];
  for (const result of results) {
    const picture = await pictures.build(object, result.poses);
    const moments = markFor(result);
    const effects = moments.length ? await pictures.rank(object, result.poses, moments) : [];
    const order = moments.map((_, i) => i).sort((a, b) => (effects[b] ?? 0) - (effects[a] ?? 0));
    out.push({ result, picture, moments, order });
  }
  return out;
}

/** "Movement, about 3 mm, tilt about 2°" or, when a small tilt caused it, "A small tilt, about 0.5°". */
function movementWords(m: MarkedMoment): string {
  const tilt = m.tiltDeg >= 1 ? `about ${Math.round(m.tiltDeg)}°` : `about ${m.tiltDeg.toFixed(1)}°`;
  if (m.gradual) {
    if (m.sizeMm < 1 && m.tiltDeg >= 0.3) return `A slow tilt, ${tilt}`;
    return `Slow drift, ${aboutMm(Math.max(1, m.sizeMm))}${m.tiltDeg >= 1 ? `, tilt ${tilt}` : ''}`;
  }
  if (m.sizeMm < 1 && m.tiltDeg >= 0.3) return `A small tilt, ${tilt}`;
  return `Movement, ${aboutMm(m.sizeMm)}${m.tiltDeg >= 1 ? `, tilt ${tilt}` : ''}`;
}

export function sentenceFor(p: PartView, attempt?: Pick<Attempt, 'kind' | 'perHold' | 'holdSeconds'>): string {
  if (attempt?.kind === 'body') return bodySentence(p.moments.map((m) => m.startLine), attempt.perHold, attempt.holdSeconds, p.result.notSeenHolds ?? 0);
  return resultSentence(p.order.map((i) => p.moments[i]!), p.result);
}

function describe(attempt: Attempt, p: PartView): string {
  return `SIMULATED practice picture of a ${OBJECT_LABELS[attempt.object].toLowerCase()}. ${sentenceFor(p, attempt)}`;
}

/** A picture canvas. Changing `data` fades from the old picture to the new one. */
export function PictureFrame({ data, scale, label, size = 'large' }: { data: Float32Array | null; scale: number; label: string; size?: 'large' | 'small' }) {
  const a = useRef<HTMLCanvasElement>(null);
  const b = useRef<HTMLCanvasElement>(null);
  const [front, setFront] = useState<'a' | 'b'>('a');
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; drawPicture(a.current, data, scale); return; }
    const next = front === 'a' ? b.current : a.current;
    drawPicture(next, data, scale);
    setFront(front === 'a' ? 'b' : 'a');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, scale]);
  return (
    <div className={`frame ${size}`} role="img" aria-label={label}>
      <canvas ref={a} width={GRID} height={GRID} className="picture fade" style={{ opacity: front === 'a' ? 1 : 0 }} aria-hidden="true" />
      <canvas ref={b} width={GRID} height={GRID} className="picture fade" style={{ opacity: front === 'b' ? 1 : 0 }} aria-hidden="true" />
      <span className="sim-label" aria-hidden="true">SIMULATED</span>
    </div>
  );
}

function PartPicker({ count, value, onChange }: { count: number; value: number; onChange: (i: number) => void }) {
  if (count < 2) return null;
  return (
    <div className="parts" role="group" aria-label="Choose a part">
      {Array.from({ length: count }, (_, i) => (
        <button key={i} type="button" className="chip" aria-pressed={value === i} onClick={() => onChange(i)}>Part {i + 1}</button>
      ))}
    </div>
  );
}

/** The words burned into a saved picture (spec feature 18). */
export function pictureLabel(attempt: Attempt, p: PartView): string[] {
  const day = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  const n = p.moments.length;
  return [
    'Keepstill practice picture. SIMULATED, not a medical image.',
    `${OBJECT_LABELS[attempt.object]} · ${attempt.kind === 'body' ? 'body' : 'head'} rehearsal · ${day} · ${n === 0 ? 'no movements' : n === 1 ? 'one movement' : `${n} movements`}`,
    ...(attempt.demo ? ['Demo: the movement was made up by the app.'] : []),
  ];
}

function SavePicture({ attempt, p }: { attempt: Attempt; p: PartView }) {
  const [msg, setMsg] = useState('');
  const save = async () => {
    const png = await picturePng(p.picture, attempt.scale, pictureLabel(attempt, p));
    setMsg((await window.keepstill.savePictureAs(png)) ? 'Picture saved.' : '');
  };
  return (
    <>
      <button type="button" onClick={() => void save()}>Save picture</button>
      <span role="status" className="quiet small">{msg}</span>
    </>
  );
}

/** Shown on every demo result: the movement is not the person's. */
export function DemoNote() {
  return <p className="demo-note" role="note"><strong>SIMULATED demo.</strong> The movement was made up by the app. It is not yours.</p>;
}

// ---------- Reveal ------------------------------------------------------------------------

export function Reveal({ attempt, onExplore, onTryAgain, onLeave }: {
  attempt: Attempt; onExplore: () => void; onTryAgain: () => void; onLeave: () => void;
}) {
  const [part, setPart] = useState(0);
  const p = attempt.parts[part]!;
  const exploreRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { exploreRef.current?.focus(); }, []);
  return (
    <main className="screen results">
      <h1 className="title">{attempt.demo ? 'Here is the demo picture.' : 'Here is your picture.'}</h1>
      {attempt.demo && <DemoNote />}
      <PartPicker count={attempt.parts.length} value={part} onChange={setPart} />
      <PictureFrame data={p.picture} scale={attempt.scale} label={describe(attempt, p)} />
      <p className="sentence">It is a {OBJECT_LABELS[attempt.object].toLowerCase()}. {sentenceFor(p, attempt)}</p>
      <div className="actions">
        <button ref={exploreRef} type="button" className="primary" onClick={onExplore}>Explore</button>
        <button type="button" onClick={onTryAgain}>Try again</button>
        <button type="button" onClick={onLeave}>Leave</button>
      </div>
    </main>
  );
}

// ---------- Explore -----------------------------------------------------------------------

export function Explore({ attempt, pictures, canCompare, onTryAgain, onCompare, onLeave, onDeleteAll, onSoundOff, onShorter }: {
  attempt: Attempt; pictures: Pictures; canCompare: boolean;
  onTryAgain: () => void; onCompare: () => void; onLeave: () => void; onDeleteAll: () => void;
  /** Offered when movement may be hard to control. Null when it does not apply. */
  onSoundOff: (() => void) | null; onShorter: (() => void) | null;
}) {
  const [part, setPart] = useState(0);
  const [undone, setUndone] = useState<Set<number>>(new Set());
  const [shown, setShown] = useState<Float32Array | null>(attempt.parts[0]!.picture);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [table, setTable] = useState(false);
  const p = attempt.parts[part]!;
  // The three biggest are marked when there are more than three; only the first says "most".
  const most = useMemo(() => new Map((p.moments.length > 3 ? p.order.slice(0, 3) : []).map((m, rank) => [m, rank])), [p]);

  useEffect(() => { setUndone(new Set()); setShown(p.picture); }, [p]);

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
        <PartPicker count={attempt.parts.length} value={part} onChange={setPart} />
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
          <p>{attempt.kind === 'body' ? 'Your chest stayed still during every hold.' : 'No movements found in this part.'}</p>
        ) : (
          <ol className="moments">
            {p.moments.map((m, i) => (
              <li key={i} className={undone.has(i) ? 'undone' : ''}>
                <span className="when">{attempt.kind === 'body' ? `H${Math.floor(m.startLine / attempt.perHold) + 1}` : clockTime(m.atSeconds)}</span>
                <span className="what">
                  {attempt.kind === 'body'
                    ? <><span aria-hidden="true" className="tri">∿</span> {bodyMomentWords(m.startLine, attempt.perHold, attempt.holdSeconds)}</>
                    : <><span aria-hidden="true" className="tri">▲</span> {movementWords(m)}{m.lasting ? ', and you stayed there' : ''}</>}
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
        {attempt.parts.some((x) => movedOften(x.moments, x.result, { headSizes: attempt.kind !== 'body' })) && (onSoundOff || onShorter) && (
          <div className="help gentle" role="note">
            <p>{MOVED_OFTEN_WORDS}</p>
            <div className="actions">
              {onSoundOff && <button type="button" onClick={onSoundOff}>Try with the sound off</button>}
              {onShorter && <button type="button" onClick={onShorter}>Choose a shorter rehearsal</button>}
            </div>
          </div>
        )}

        <div className="actions">
          <button type="button" className="primary" onClick={onTryAgain}>Try again</button>
          {canCompare && <button type="button" onClick={onCompare}>Compare</button>}
          <SavePicture attempt={attempt} p={p} />
          <button type="button" onClick={onLeave}>Leave</button>
        </div>
        {!confirmDelete ? (
          <button type="button" className="link" onClick={() => setConfirmDelete(true)}>Delete everything</button>
        ) : (
          <div className="confirm" role="alertdialog" aria-labelledby="del-q">
            <p id="del-q">Delete every picture, movement record and setting from this session?</p>
            <button type="button" onClick={onDeleteAll}>Delete everything</button>
            <button type="button" onClick={() => setConfirmDelete(false)}>Keep them</button>
          </div>
        )}
      </section>
    </main>
  );
}

/** Short label for a moment, for the timeline buttons and the table. */
function momentLabel(m: MarkedMoment, attempt: Attempt): string {
  return attempt.kind === 'body' ? bodyMomentWords(m.startLine, attempt.perHold, attempt.holdSeconds) : `${movementWords(m)} at ${clockTime(m.atSeconds)}`;
}

/**
 * The timeline (spec section 14): movement as triangles, waiting as hatching, talking as a dotted bar (hidden, see SHOW_TALKING)
 * and, for head scans, the breathing line. Colour is never the only sign. Pressing a triangle undoes
 * that moment, the same as the button in the list.
 */
function Timeline({ view, attempt, undone, onToggle }: {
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
function Legend({ attempt, view }: { attempt: Attempt; view: PartView }) {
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
function TimelineTable({ view, attempt, undone }: { view: PartView; attempt: Attempt; undone: Set<number> }) {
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

export function Compare({ attempts, onTryAgain, onBack }: { attempts: Attempt[]; onTryAgain: () => void; onBack: () => void }) {
  const [left, setLeft] = useState(attempts.length - 2);
  const [right, setRight] = useState(attempts.length - 1);
  const [part, setPart] = useState(0);
  const a = attempts[left]!;
  const b = attempts[right]!;
  const parts = Math.min(a.parts.length, b.parts.length);
  const pa = a.parts[Math.min(part, parts - 1)]!;
  const pb = b.parts[Math.min(part, parts - 1)]!;
  // Same object, same size and brightness.
  const scale = Math.max(a.scale, b.scale);
  const same = a.object === b.object;
  const pick = (value: number, set: (n: number) => void, label: string) => (
    <label className="select">{label}{' '}
      <select value={value} onChange={(e) => set(Number(e.target.value))}>
        {attempts.map((t, i) => <option key={i} value={i}>Attempt {t.number}</option>)}
      </select>
    </label>
  );
  return (
    <main className="screen results">
      <h1 className="title">Compare</h1>
      <div className="parts">{pick(left, setLeft, 'Left')}{pick(right, setRight, 'Right')}</div>
      <PartPicker count={parts} value={part} onChange={setPart} />
      {!same && <p>These attempts used different hidden objects, so they can't be compared fairly.</p>}
      <div className="compare">
        {[{ t: a, p: pa }, { t: b, p: pb }].map(({ t, p }, i) => (
          <figure key={i}>
            <PictureFrame data={p.picture} scale={scale} size="small" label={`Attempt ${t.number}. ${describe(t, p)}`} />
            <figcaption>Attempt {t.number}: {sentenceFor(p, t)}</figcaption>
            <Timeline view={p} attempt={t} />
          </figure>
        ))}
      </div>
      {same && <p className="sentence">{compareWords(pa.moments.length, pb.moments.length)}</p>}
      <div className="actions">
        <button type="button" className="primary" onClick={onTryAgain}>Rehearse again</button>
        <button type="button" onClick={onBack}>Back</button>
      </div>
    </main>
  );
}
