import { useEffect, useRef } from 'react';
import { Caption } from './sessionDetails.tsx';

export function Stopped({ onRest, onContinue, onLeave, caption }: { onRest: () => void; onContinue: () => void; onLeave: () => void; caption: string | null }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <main className="screen narrow calm">
      <h1 ref={ref} tabIndex={-1} className="title">Stopped. Take your time.</h1>
      <p>The sound, the scan and the camera are off.</p>
      <div className="actions equal">
        <button type="button" onClick={onRest}>Rest</button>
        <button type="button" onClick={onContinue}>Continue</button>
        <button type="button" onClick={onLeave}>Leave</button>
      </div>
      <Caption words={caption} />
    </main>
  );
}

export function Rest({ onContinue, onLeave }: { onContinue: () => void; onLeave: () => void }) {
  return (
    <main className="screen narrow calm">
      <h1 className="title">Rest as long as you like.</h1>
      <p>Nothing is running.</p>
      <div className="actions equal">
        <button type="button" onClick={onContinue}>Continue</button>
        <button type="button" onClick={onLeave}>Leave</button>
      </div>
    </main>
  );
}

export function Problem({ words, onRetry, onLeave, onSettings, finishedParts, onDemo, canRetry }: { words: string; onRetry: () => void; onLeave: () => void; onSettings: (() => void) | null; finishedParts: number; onDemo: () => void; canRetry: boolean }) {
  return (
    <main className="screen narrow calm">
      <h1 className="title">{onSettings ? 'A Presage key is needed.' : canRetry ? 'The camera reading stopped.' : 'Presage credits have run out.'}</h1>
      <p role="alert">{words}</p>
      <div className="actions equal">
        {onSettings && <button type="button" className="primary" onClick={onSettings}>Open Settings</button>}
        {canRetry && <button type="button" onClick={onRetry}>{onSettings ? 'Try again' : 'Start the camera again'}</button>}
        <button type="button" onClick={onLeave}>{finishedParts > 0 ? 'See the finished parts' : 'Leave'}</button>
        {finishedParts === 0 && <button type="button" onClick={onDemo}>Try the demo</button>}
      </div>
    </main>
  );
}
