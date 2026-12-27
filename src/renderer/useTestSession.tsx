import { useCallback, useEffect, useRef, useState } from 'react';
import { GRID, type ObjectName } from '../core/picture/objects.ts';
import { errorWords } from '../core/session/wording.ts';
import { type SensingState } from '../shared/messages.ts';
import { LiveSession, type LiveView, type ScanKind } from './liveSession.ts';
import { SCAN_SECONDS } from './TestPage.tsx';

export function useTestSession() {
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
      if (e.k === 'error') {
        session.stop();
        setError(errorWords(e.code));
      }
    });
    const offState = window.keepstill.onState((s) => {
      setSensing(s);
      if (s.state === 'starting') session.reset();
      if (s.state === 'stopped') {
        session.stop();
        if (s.reason === 'sleep') setError('Camera stopped when the computer was locked or went to sleep.');
        if (s.reason === 'no_key') setError('No Presage key found. Go back, open Settings to add one, then try again.');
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
    stopClickedAt.current = null;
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
  return { sensing, error, kind, setKind, object, setObject, view, stopNote, canvasRef, stop, cameraOn, scanning, startCamera, startScan, lines, head };
}
