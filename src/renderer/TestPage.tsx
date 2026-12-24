import { GRID, OBJECT_LABELS, OBJECT_NAMES, type ObjectName } from '../core/picture/objects.ts';
import { useTestSession } from './useTestSession.tsx';
import { BreathingLine } from './TestTrace.tsx';

export const SCAN_SECONDS = 45;

export function TestPage({ onBack }: { onBack: () => void }) {
  const { sensing, error, kind, setKind, object, setObject, view, stopNote, canvasRef, stop, cameraOn, scanning, startCamera, startScan, lines, head } = useTestSession();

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
