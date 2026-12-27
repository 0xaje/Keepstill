import { useEffect, useRef, useState } from 'react';
import { GRID, OBJECT_LABELS } from '../core/picture/objects.ts';
import { drawPicture, picturePng } from './pictures.ts';
import { type PartView, type Attempt, sentenceFor } from './results.tsx';

export function describe(attempt: Attempt, p: PartView): string {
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

export function PartPicker({ count, value, onChange, disabled }: { disabled?: boolean; count: number; value: number; onChange: (i: number) => void }) {
  if (count < 2) return null;
  return (
    <div className="parts" role="group" aria-label="Choose a part">
      {Array.from({ length: count }, (_, i) => (
        <button key={i} disabled={disabled} type="button" className="chip" aria-pressed={value === i} onClick={() => onChange(i)}>Part {i + 1}</button>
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

export function SavePicture({ attempt, p, shown, removed, busy }: {
  attempt: Attempt; p: PartView; shown: Float32Array; removed: number; busy: boolean;
}) {
  const [msg, setMsg] = useState('');
  const save = async () => {
    try {
      const labels = pictureLabel(attempt, p);
      if (removed) labels.push('Rebuilt with ' + removed + (removed === 1 ? ' movement removed.' : ' movements removed.'));
      const png = await picturePng(shown, attempt.scale, labels);
      setMsg((await window.keepstill.savePictureAs(png)) ? 'Picture saved.' : '');
    } catch {
      setMsg('Could not save the picture. Try another folder.');
    }
  };
  return (
    <>
      <button type="button" disabled={busy} onClick={() => void save()}>Save picture</button>
      <span role="status" className="quiet small">{msg}</span>
    </>
  );
}

/** Shown on every demo result: the movement is not the person's. */
export function DemoNote() {
  return <p className="demo-note" role="note"><strong>SIMULATED demo.</strong> The movement was made up by the app. It is not yours.</p>;
}
