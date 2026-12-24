import { comparable } from './attempts.ts';
import { useState } from 'react';
import { compareWords, tooMuchWaiting } from '../core/session/rehearsal.ts';
import { type Attempt, sentenceFor } from './results.tsx';
import { describe, PictureFrame, PartPicker, DemoNote } from './PictureFrame.tsx';
import { Timeline } from './Timeline.tsx';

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
  const same = comparable(a, b) && left !== right;
  const unclear = tooMuchWaiting(pa.result) || tooMuchWaiting(pb.result);
  const pick = (value: number, set: (n: number) => void, label: string) => (
    <label className="select">{label}{' '}
      <select value={value} onChange={(e) => set(Number(e.target.value))}>
        {attempts.map((t, i) => <option key={i} value={i}>{t.demo ? 'SIMULATED demo' : 'Live'} · {t.kind} · Attempt {t.number}</option>)}
      </select>
    </label>
  );
  return (
    <main className="screen results">
      <h1 className="title">Compare</h1>
      {a.demo && <DemoNote />}
      <div className="parts">{pick(left, setLeft, 'Left')}{pick(right, setRight, 'Right')}</div>
      <PartPicker count={parts} value={part} onChange={setPart} />
      {!same && <p>Choose two different attempts with the same scan and duration.</p>}
      <div className="compare">
        {[{ t: a, p: pa }, { t: b, p: pb }].map(({ t, p }, i) => (
          <figure key={i}>
            <PictureFrame data={p.picture} scale={scale} size="small" label={`Attempt ${t.number}. ${describe(t, p)}`} />
            <figcaption>{t.demo ? 'SIMULATED demo' : 'Live'} · {t.kind} · Attempt {t.number}: {sentenceFor(p, t)}</figcaption>
            <Timeline view={p} attempt={t} />
          </figure>
        ))}
      </div>
      {same && unclear && <p>There wasn't enough clear camera time to compare fairly.</p>}
      {same && !unclear && <p className="sentence">{compareWords(pa.moments.length, pb.moments.length)}</p>}
      <div className="actions">
        <button type="button" className="primary" onClick={onTryAgain}>Rehearse again</button>
        <button type="button" onClick={onBack}>Back</button>
      </div>
    </main>
  );
}
