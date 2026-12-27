import { useCallback } from 'react';
import { HEAD_PLANS } from '../core/session/rehearsal.ts';
import { drawPicture } from './pictures.ts';
import { Rehearsal, type SessionRun } from './rehearsal.ts';
import { BodyRehearsal } from './bodyRehearsal.ts';
import { BODY_PLANS } from '../core/session/body.ts';
import { DemoRun } from './demoRun.ts';
import { type PracticeState } from './practiceState.tsx';

export function useStart(state: PracticeState, { stopAll, finished }: { stopAll: () => void; finished: () => void }) {
  const {
    setScreen, kind, length, bodyLength, holdSeconds, pattern, watch, consent,
    setProblem, setSnap, pictures, sound, voice, rehearsal, liveCanvas, liveScale,
    object,
  } = state;
  const beginSession = useCallback(() => {
    if (!consent.current) { setScreen('safety'); return; }
    setProblem(null);
    const onFinished = () => { void finished(); };
    const r: SessionRun = kind === 'body'
      ? new BodyRehearsal(BODY_PLANS[bodyLength], holdSeconds, pattern, object.current, { pictures, sound, voice, onFinished })
      : new Rehearsal(HEAD_PLANS[length], object.current, {
        pictures, sound, voice,
        rebase: () => window.keepstill.rebase(),
        onChange: () => {},
        onFinished,
      });
    rehearsal.current = r;
    pictures.onLive = (data) => { if (watch) drawPicture(liveCanvas.current, data, liveScale.current); };
    void pictures.scale(object.current).then((s) => { liveScale.current = s; });
    void window.keepstill.start();
    r.position();
    setSnap(r.snapshot());
    setScreen('session');
  }, [kind, length, bodyLength, holdSeconds, pattern, pictures, sound, voice, finished, watch]);

  /** The no-camera demo: SIMULATED movement, no camera, no Presage key or credits. */
  const startDemo = useCallback(() => {
    stopAll();
    consent.current = false;
    setProblem(null);
    const r = new DemoRun(object.current, { pictures, sound, voice, onFinished: () => { void finished(); } });
    rehearsal.current = r;
    pictures.onLive = (data) => drawPicture(liveCanvas.current, data, liveScale.current);
    void pictures.scale(object.current).then((s) => { liveScale.current = s; });
    r.position();
    setSnap(r.snapshot());
    setScreen('session');
  }, [stopAll, pictures, sound, voice, finished]);

  /** Continue after a stop or a problem: camera back on, position check, then carry on. */
  const resume = useCallback(() => {
    const r = rehearsal.current;
    if (r instanceof DemoRun) { startDemo(); return; }
    if (r instanceof BodyRehearsal && r.limitReached) { finished(); return; }
    if (!r || !consent.current) { beginSession(); return; }
    setProblem(null);
    void window.keepstill.start();
    r.position();
    setSnap(r.snapshot());
    setScreen('session');
  }, [beginSession, startDemo, finished]);

  return { beginSession, startDemo, resume };
}
