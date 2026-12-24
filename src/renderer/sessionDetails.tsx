import { useEffect, useRef } from 'react';
import { type Snapshot } from './rehearsal.ts';

export function Between({ snap, partSeconds, onContinueNow, onFinishEarly }: { snap: Snapshot; partSeconds: number; onContinueNow: () => void; onFinishEarly: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <>
      <h1 className="title">That part is finished.</h1>
      <p className="instruction">Move if you need to. Swallow, stretch, then settle back.</p>
      <p className="countdown" aria-live="off">{Math.ceil(snap.betweenLeftMs / 1000)}</p>
      <p className="quiet">Part {snap.partIndex + 2} of {snap.parts} starts by itself. {snap.body ? `It has ${snap.body.holds} holds.` : `It lasts ${partSeconds} seconds.`}</p>
      <div className="actions">
        <button ref={ref} type="button" className="primary" onClick={onContinueNow}>Continue now</button>
        <button type="button" onClick={onFinishEarly}>Finish early</button>
      </div>
    </>
  );
}

export function Caption({ words }: { words: string | null }) {
  return <p className="caption" aria-live="polite">{words ?? ''}</p>;
}

export function BreathingLine({ values }: { values: number[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    if (values.length < 2) return;
    let lo = Infinity, hi = -Infinity;
    for (const v of values) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const span = hi - lo || 1;
    ctx.strokeStyle = '#8FC7B5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    values.forEach((v, i) => {
      const x = (i / (values.length - 1)) * c.width;
      const y = c.height - 4 - ((v - lo) / span) * (c.height - 8);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }, [values]);
  return <canvas ref={ref} width={480} height={72} className="breathing" role="img" aria-label="Your breathing over the last ten seconds." />;
}

// ---------- After a stop (spec section 15) -----------------------------------------------------
