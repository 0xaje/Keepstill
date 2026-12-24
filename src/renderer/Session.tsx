import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { GRID } from '../core/picture/objects.ts';
import { clockTime } from '../core/session/rehearsal.ts';
import { type SensingState } from '../shared/messages.ts';
import { type Snapshot } from './rehearsal.ts';
import { Preparation } from './Preparation.tsx';
import { Between, Caption, BreathingLine } from './sessionDetails.tsx';

export function Session({ snap, sensing, caption, watch, canvasRef, silent, partSeconds, onPositioned, onStop, onContinueNow, onFinishEarly, onHeadInstead }: {
  snap: Snapshot | null; sensing: SensingState; caption: string | null; watch: boolean;
  canvasRef: RefObject<HTMLCanvasElement | null>; silent: boolean; partSeconds: number;
  onPositioned: () => void; onStop: () => void; onContinueNow: () => void; onFinishEarly: () => void; onHeadInstead: () => void;
}) {
  const [pointer, setPointer] = useState(true);
  const hideTimer = useRef<number | null>(null);
  const stage = snap?.stage ?? 'position';
  const dark = stage === 'warning' || stage === 'scanning';

  // Hide the pointer during the scan; any mouse movement brings Stop back.
  useEffect(() => {
    if (!dark) { setPointer(true); return; }
    const wake = () => {
      setPointer(true);
      if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
      hideTimer.current = window.setTimeout(() => setPointer(false), 2500);
    };
    wake();
    window.addEventListener('mousemove', wake);
    return () => { window.removeEventListener('mousemove', wake); if (hideTimer.current !== null) window.clearTimeout(hideTimer.current); };
  }, [dark]);

  let body: ReactNode = null;

  if (!snap) body = <p className="status" role="status">Starting.</p>;
  else if (stage === 'position' || stage === 'settle') {
    body = <Preparation snap={snap} sensing={sensing} onPositioned={onPositioned} onHeadInstead={onHeadInstead} />;
  } else if (dark && snap.body) {
    const b = snap.body;
    body = (
      <>
        <p className="part">Part {snap.partIndex + 1} of {snap.parts} · hold {Math.min(b.holdIndex + 1, b.holds)} of {b.holds}</p>
        <p className="command" role="status" aria-live="assertive">{b.words}</p>
        {b.phase === 'hold' && <p className="countdown" aria-live="off">{Math.ceil(b.leftMs / 1000)}</p>}
        {b.phase === 'rest' && <p className="quiet">Next hold in {Math.ceil(b.leftMs / 1000)} seconds.</p>}
        <div className={`frame scan-frame small-frame ${watch ? '' : 'plain'}`}>
          <canvas ref={canvasRef} width={GRID} height={GRID} className="picture" aria-hidden="true" style={{ visibility: watch ? 'visible' : 'hidden' }} />
          <div className="developing" style={{ top: `${snap.progress * 100}%` }} aria-hidden="true" />
          {watch && <span className="sim-label" aria-hidden="true">SIMULATED</span>}
        </div>
        <BreathingLine values={snap.chest} />
        {!snap.status.running && <p className="instruction">{snap.status.words}</p>}
        {silent && b.phase === 'hold' && <p className="quiet">The scanner noise would be playing now.</p>}
        {snap.lost && (
          <div className="actions">
            <p className="quiet">The scan has waited a while. You can finish here. Any finished parts are kept.</p>
            <button type="button" onClick={onFinishEarly}>Finish here</button>
          </div>
        )}
      </>
    );
  } else if (dark) {
    const waiting = stage === 'scanning' && !snap.status.running && snap.status.state !== 'gap';
    body = (
      <>
        {snap.demo && <p className="demo-note" role="note"><strong>SIMULATED demo.</strong> No camera is on. The movement is made up by the app.</p>}
        <p className="part">Part {snap.partIndex + 1} of {snap.parts}</p>
        <div className={`frame scan-frame ${watch ? '' : 'plain'}`}>
          <canvas ref={canvasRef} width={GRID} height={GRID} className="picture" aria-hidden="true" style={{ visibility: watch ? 'visible' : 'hidden' }} />
          <div className="developing" style={{ top: `${snap.progress * 100}%` }} aria-hidden="true" />
          {watch && <span className="sim-label" aria-hidden="true">SIMULATED</span>}
        </div>
        <p className="quiet time" aria-hidden="true">{stage === 'warning' ? 'Starting' : clockTime(snap.partLeftMs / 1000)} </p>
        <p className="sr-only" role="status">{stage === 'warning' ? 'The scan is about to start.' : waiting ? "The scan is waiting because the camera can't see you." : `Part ${snap.partIndex + 1} of ${snap.parts} is running.`}</p>
        {waiting && <p className="instruction">{snap.status.words}</p>}
        {silent && stage === 'scanning' && !waiting && <p className="quiet">The scanner noise would be playing now.</p>}
        {snap.lost && (
          <div className="actions">
            <button type="button" onClick={onFinishEarly}>Finish here</button>
          </div>
        )}
      </>
    );
  } else if (stage === 'between') {
    body = <Between snap={snap} partSeconds={partSeconds} onContinueNow={onContinueNow} onFinishEarly={onFinishEarly} />;
  }

  return (
    <main className={`screen session ${dark ? 'dark' : ''} ${pointer ? '' : 'no-pointer'}`}>
      <div className="session-body">{body}</div>
      <Caption words={caption} />
      <button type="button" className={`stop corner ${pointer ? '' : 'faded'}`} onClick={onStop} aria-keyshortcuts="Space Escape">Stop</button>
    </main>
  );
}
