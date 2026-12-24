import { retryAttempt } from './attempts.ts';
import { useCallback } from 'react';
import { type SoundMode } from './sound.ts';
import { type PracticeState } from './practiceState.tsx';

export function useActions(state: PracticeState, { stopAll, finished, beginSession, startDemo }: { stopAll: () => void; finished: () => void; beginSession: () => void; startDemo: () => void }) {
  const {
    setScreen, soundSet, setSoundSet, attempts, setAttempts, soundMode, setSoundMode, volume,
    voiceOn, pictures, sound, rehearsal, settings, setSettingsState, applySettings,
  } = state;
  const leave = useCallback(() => {
    stopAll();
    const r = rehearsal.current;
    if (r && r.results.length > 0) { void finished(); return; }
    rehearsal.current = null;
    setScreen('home');
  }, [stopAll, finished]);

  const leaveResults = useCallback(() => {
    // Movement records are cleared when results close (spec section 16).
    setAttempts([]);
    pictures.stop();
    setScreen('home');
  }, [pictures]);

  /** Delete everything (spec section 16): pictures, movement records and settings. */
  const deleteAll = useCallback(async () => {
    setAttempts([]);
    pictures.stop();
    applySettings(await window.keepstill.deleteEverything());
    setSoundSet(false);
    setScreen('home');
  }, [pictures, applySettings]);

  const tryAgain = useCallback(() => { retryAttempt(attempts.at(-1), startDemo, beginSession); }, [attempts, startDemo, beginSession]);

  const positioned = useCallback(() => {
    if (!soundSet) { setScreen('sound'); return; }
    rehearsal.current?.positioned();
  }, [soundSet]);

  const soundDone = useCallback((mode?: SoundMode) => {
    sound.quietPart();
    if (mode) { setSoundMode(mode); sound.setMode(mode); }
    setSoundSet(true);
    // The sound choices are remembered as settings.
    void window.keepstill.setSettings({ ...settings, soundMode: mode ?? soundMode, volume, voiceOn }).then(setSettingsState);
    setScreen('session');
    rehearsal.current?.positioned();
  }, [sound, settings, soundMode, volume, voiceOn]);

  return { leave, leaveResults, deleteAll, tryAgain, positioned, soundDone };
}
