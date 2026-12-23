// Test page (spec section 18): live signals drive a live practice picture. For developers.

import { useCallback, useEffect, useRef, useState } from 'react';
import { GRID, OBJECT_LABELS, OBJECT_NAMES, type ObjectName } from '../core/picture/objects.ts';
import { errorWords } from '../core/session/wording.ts';
import type { SensingState } from '../shared/messages.ts';
import { LiveSession, type LiveView, type ScanKind } from './liveSession.ts';

const SCAN_SECONDS = 45;

export function TestPage({ onBack }: { onBack: () => void }) {
  const [sensing, setSensing] = useState<SensingState>({ state: 'stopped', reason: 'stop' });
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<ScanKind>('head');
  const [object, setObject] = useState<ObjectName>('pocket_watch');
  const [view, setView] = useState<LiveView | null>(null);
  const [stopNote, setStopNote] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sessionRef = useRef<LiveSession | null>(null);
  const stopClickedAt = useRef<number | null>(null);

  const draw = useCallback((data: Float32Array, scale: number) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const img = ctx.createImageData(GRID, GRID);
    for (let i = 0; i < GRID * GRID; i++) {
      // Gentle curve so faint ghosts stay visible; warm darkroom tone.
      const v = Math.min(1, Math.sqrt((data[i] ?? 0) / scale));
      img.data[4 * i] = 241 * v;
      img.data[4 * i + 1] = 232 * v;
      img.data[4 * i + 2] = 216 * v;
      img.data[4 * i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, []);

  useEffect(() => {
    const session = new LiveSession((data, scale) => draw(data, scale), () => window.keepstill.rebase());
    sessionRef.current = session;
    const offEvent = window.keepstill.onEvent((e) => {
      session.event(e);
      if (e.k === 'error') setError(errorWords(e.code));
    });
    const offState = window.keepstill.onState((s) => {
      setSensing(s);
      if (s.state === 'stopped') {
        session.stop();
        if (s.reason === 'no_key') setError('No Presage key found. Add it to the .env file, then try again.');
        if (s.reason === 'crash') setError('The camera reading stopped unexpectedly. The picture so far is kept. Start again when ready.');
        if (s.reason === 'stop' && stopClickedAt.current !== null) {
          const total = performance.now() - stopClickedAt.current;
          setStopNote(`Stopped. Picture stopped at once; camera process ended ${Math.round(s.ms ?? 0)} ms after Stop reached it (${Math.round(total)} ms from your click).`);
          stopClickedAt.current = null;
        }
      }
    });
    const timer = window.setInterval(() => setView(session.view()), 100);
    return () => { offEvent(); offState(); window.clearInterval(timer); session.stop(); };
  }, [draw]);

  const stop = useCallback(() => {
    stopClickedAt.current = performance.now();
    sessionRef.current?.stop();
    void window.keepstill.stop();
  }, []);

  // Esc stops from any state (spec rule: Stop ends sound, scan and camera within 100 ms).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') stop(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stop]);

  const cameraOn = sensing.state === 'running' || sensing.state === 'starting';
  const scanning = view?.phase === 'scanning' || view?.phase === 'referencing' || view?.phase === 'learning';

  const startCamera = () => {
    setError(null);
    setStopNote(null);
    void window.keepstill.start();
  };

  const startScan = () => {
    setStopNote(null);
    const canvas = canvasRef.current;
    canvas?.getContext('2d')?.clearRect(0, 0, GRID, GRID);
    sessionRef.current?.begin(kind, object, SCAN_SECONDS);
  };

  const lines = view?.linesDone ?? 0;
  const head = view?.head;

  return (
    <main className="page">
      <header className="top">
        <h1><span className="mark" aria-hidden="true" />Keepstill</h1>
        <p className="quiet">Live signal test. The picture is SIMULATED practice, never a real scan, and not medical advice.</p>
        <button type="button" className="link" onClick={() => { stop(); onBack(); }}>Back to Keepstill</button>
      </header>

      <section className="frame-area">
        <div className="frame">
          <canvas
            ref={canvasRef}
            width={GRID}
            height={GRID}
            className="picture"
            role="img"
            aria-label={`SIMULATED practice picture of a ${OBJECT_LABELS[object].toLowerCase()}, ${lines} of ${GRID} lines collected.`}
          />
          {scanning && <div className="developing" style={{ top: `${(view?.progress ?? 0) * 100}%` }} aria-hidden="true" />}
          <span className="sim-label">SIMULATED</span>
        </div>
        <p className="status" role="status" aria-live="polite">
          {error ?? (cameraOn ? view?.status.words ?? 'Starting the camera.' : 'Camera off.')}
        </p>
        {stopNote && <p className="quiet small" role="status">{stopNote}</p>}
      </section>

      <section className="controls" aria-label="Controls">
        {!cameraOn ? (
          <button type="button" className="primary" onClick={startCamera}>Turn on camera</button>
        ) : (
          <>
            <fieldset disabled={scanning}>
              <legend>Picture</legend>
              <label><input type="radio" name="kind" checked={kind === 'head'} onChange={() => setKind('head')} /> Head (moves with your head)</label>
              <label><input type="radio" name="kind" checked={kind === 'body'} onChange={() => setKind('body')} /> Body (moves with your breathing)</label>
              <label className="select">
                Object{' '}
                <select value={object} onChange={(e) => setObject(e.target.value as ObjectName)}>
                  {OBJECT_NAMES.map((n) => <option key={n} value={n}>{OBJECT_LABELS[n]}</option>)}
                </select>
              </label>
            </fieldset>
            <button type="button" className="primary" onClick={startScan} disabled={scanning || sensing.state !== 'running'}>
              {view?.phase === 'done' || view?.phase === 'stopped' ? 'Scan again' : `Start a ${SCAN_SECONDS} second picture`}
            </button>
          </>
        )}
        <button type="button" className="stop" onClick={stop} aria-keyshortcuts="Escape">Stop</button>
      </section>

      <section className="signals" aria-label="Live signals">
        <dl>
          <div><dt>Head shift</dt><dd>{head ? `${Math.hypot(head.dxMm, head.dyMm).toFixed(1)} ${head.inMm ? 'mm' : 'units'}` : '–'}</dd></div>
          <div><dt>Head tilt</dt><dd>{head ? `${head.tiltDeg.toFixed(1)}°` : '–'}</dd></div>
          <div><dt>Breathing rate</dt><dd>{view?.ratePerMin != null ? `${view.ratePerMin.toFixed(0)} a minute` : cameraOn ? 'Still measuring' : '–'}</dd></div>
          <div><dt>Lines</dt><dd>{lines} of {GRID}</dd></div>
        </dl>
        <BreathingLine values={view?.chest ?? []} />
        <p className="quiet small">Face points and the breathing reading come from Presage SmartSpectra on this computer. Video is never saved.</p>
      </section>
    </main>
  );
}

function BreathingLine({ values }: { values: number[] }) {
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
