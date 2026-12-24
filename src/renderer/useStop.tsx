import { useCallback, useEffect } from 'react';
import { errorWords } from '../core/session/wording.ts';
import { DemoRun } from './demoRun.ts';
import { LIVE, type PracticeState } from './practiceState.tsx';

export function useStop(state: PracticeState) {
  const { screen, setScreen, setKeyProblem, setCreditsOut, setSensing, setProblem, setSnap, sound, voice, rehearsal, screenRef } = state;
  // ---------- stop: from any state, sound, voice, picture and camera end at once ----------

  const stopAll = useCallback(() => {
    rehearsal.current?.stop();
    sound.stopAll();
    voice.stop();
    void window.keepstill.stop();
  }, [sound, voice]);

  const stopPressed = useCallback(() => {
    stopAll();
    // Keep the confirmation visual. Stop must also silence the guide.
    setScreen('stopped');
  }, [stopAll]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (screenRef.current === 'test') return;
      const live = LIVE.includes(screenRef.current);
      // Space stops during the session; on the sound screen Space still works its controls.
      if (e.key === 'Escape' && live) { e.preventDefault(); stopPressed(); }
      if (e.key === ' ' && screenRef.current === 'session') { e.preventDefault(); stopPressed(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stopPressed]);

  // ---------- sensing events ----------------------------------------------------------------

  useEffect(() => {
    const offEvent = window.keepstill.onEvent((e) => {
      if (screenRef.current === 'test') return;
      if (rehearsal.current instanceof DemoRun) return;
      rehearsal.current?.event(e);
      if (e.k === 'error' && LIVE.includes(screenRef.current)) {
        stopAll();
        setKeyProblem(e.code === 2 || e.code === 13);
        setCreditsOut(e.code === 4);
        setProblem(errorWords(e.code));
        setScreen('problem');
      }
    });
    const offState = window.keepstill.onState((s) => {
      if (rehearsal.current instanceof DemoRun) return;
      setSensing(s);
      if (screenRef.current === 'test') return;
      if (s.state === 'stopped' && LIVE.includes(screenRef.current)) {
        if (s.reason === 'no_key') {
          stopAll();
          setKeyProblem(true);
          setCreditsOut(false);
          setProblem('Keepstill needs a Presage key to read your movement. Open Settings to add one.');
          setScreen('problem');
        } else if (s.reason === 'crash') {
          stopAll();
          setKeyProblem(false);
          setCreditsOut(false);
          setProblem('The camera reading stopped unexpectedly. The sound is off and any finished parts are kept.');
          setScreen('problem');
        } else if (s.reason === 'sleep') {
          stopAll();
          setKeyProblem(false);
          setCreditsOut(false);
          setProblem('The computer went to sleep or was locked, so the session ended safely and the camera is off. Any finished parts are kept.');
          setScreen('problem');
        }
      }
    });
    return () => { offEvent(); offState(); };
  }, [stopAll]);

  // Poll the session ten times a second while it runs.
  useEffect(() => {
    if (screen !== 'session' && screen !== 'sound') return;
    const id = window.setInterval(() => setSnap(rehearsal.current?.snapshot() ?? null), 100);
    return () => window.clearInterval(id);
  }, [screen]);

  return { stopAll, stopPressed };
}
