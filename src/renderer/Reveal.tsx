import { useEffect, useRef, useState } from 'react';
import { OBJECT_LABELS } from '../core/picture/objects.ts';
import { type Attempt, sentenceFor } from './results.tsx';
import { describe, PictureFrame, PartPicker, DemoNote } from './PictureFrame.tsx';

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
      {attempt.limitReached && <p role="status">Eight holds reached. Only completed pictures are shown.</p>}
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
