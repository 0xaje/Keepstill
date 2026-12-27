import { useEffect, useRef, useState } from 'react';
import { STILL_POSE } from '../core/picture/engine.ts';
import { GRID } from '../core/picture/objects.ts';
import { Pictures } from './pictures.ts';
import { PictureFrame } from './results.tsx';

export function Home({ limitNote, pictures, onStart, onTest, onSettings, onDemo, onLearn, onSheet }: {
  limitNote: boolean; pictures: Pictures; onStart: () => void; onTest: () => void; onSettings: () => void; onDemo: () => void; onLearn: () => void; onSheet: () => void;
}) {
  const [data, setData] = useState<Float32Array | null>(null);
  const [scale, setScale] = useState(1);
  const start = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      const s = await pictures.scale('seed_pod');
      const d = await pictures.build('seed_pod', Array.from({ length: GRID }, () => ({ ...STILL_POSE })));
      if (live) { setScale(s); setData(d); }
    })();
    start.current?.focus();
    return () => { live = false; };
  }, [pictures]);
  return (
    <main className="screen home">
      <div className="focus-in"><PictureFrame data={data} scale={scale} label="A practice picture slowly coming into focus." /></div>
      <div className="home-text">
        <h1 className="brand"><span className="mark" aria-hidden="true" />Keepstill</h1>
        {limitNote && <p role="status">Eight holds reached. There were too few clear readings to finish a picture.</p>}
        <p className="lead">Practise keeping still for an MRI scan, at home, with your webcam.</p>
        <button ref={start} type="button" className="primary big" onClick={onStart}>Start a rehearsal</button>
        <p className="quiet small">Practice only, not medical advice. For adults 18 and over.</p>
        <button type="button" className="big-secondary" onClick={onDemo}>Try without a camera</button>
        <div className="home-links">
          <button type="button" className="link" onClick={onLearn}>What to expect</button>
          <button type="button" className="link" onClick={onSheet}>Saved pictures</button>
          <button type="button" className="link" onClick={onSettings}>Settings</button>
          <button type="button" className="link" onClick={onTest}>Test page (live signals)</button>
        </div>
      </div>
    </main>
  );
}

// ---------- Choose -------------------------------------------------------------------------
