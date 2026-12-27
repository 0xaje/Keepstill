import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { OBJECT_NAMES, type ObjectName } from '../core/picture/objects.ts';
import { type HeadLength } from '../core/session/rehearsal.ts';
import { type SensingState, DEFAULT_SETTINGS, type Settings as SettingsData } from '../shared/messages.ts';
import { Pictures } from './pictures.ts';
import { type SessionRun, type Snapshot } from './rehearsal.ts';
import { BODY_PLANS, type BodyLength, type HoldPattern, type HoldSeconds } from '../core/session/body.ts';
import { type Attempt } from './results.tsx';
import { ScannerSound, type SoundMode } from './sound.ts';
import { prefs } from './prefs.ts';
import { Voice } from './voice.ts';

type Screen =
  | 'home' | 'choose' | 'safety' | 'consent' | 'session' | 'sound'
  | 'stopped' | 'rest' | 'problem' | 'working' | 'reveal' | 'explore' | 'compare' | 'test' | 'settings' | 'learn' | 'sheet';

/** Screens where the camera may be on: Space and Esc stop everything here. */
export const LIVE: Screen[] = ['session', 'sound'];

export function usePracticeState() {
  // '#check-sound' opens the sound screen directly, for the developer self-check only.
  const [screen, setScreen] = useState<Screen>(location.hash === '#check-sound' ? 'sound' : 'home');
  const [kind, setKind] = useState<'head' | 'body'>('head');
  const [length, setLength] = useState<HeadLength>('short');
  const [bodyLength, setBodyLength] = useState<BodyLength>('short');
  const [holdSeconds, setHoldSeconds] = useState<HoldSeconds>(BODY_PLANS.short.holdSeconds);
  const [pattern, setPattern] = useState<HoldPattern>('out');
  const [watch, setWatch] = useState(false);
  const [limitNote, setLimitNote] = useState(false);
  const [testing, setTesting] = useState(false);
  const consent = useRef(false);
  const [keyProblem, setKeyProblem] = useState(false);
  const [creditsOut, setCreditsOut] = useState(false);
  const [soundSet, setSoundSet] = useState(false);
  const [sensing, setSensing] = useState<SensingState>({ state: 'stopped', reason: 'stop' });
  const [problem, setProblem] = useState<string | null>(null);
  const [caption, setCaption] = useState<string | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [soundMode, setSoundMode] = useState<SoundMode>('soft');
  const [volume, setVolume] = useState(30);
  const [voiceOn, setVoiceOn] = useState(true);

  const pictures = useMemo(() => new Pictures(), []);
  const sound = useMemo(() => new ScannerSound(), []);
  const captionTimer = useRef<number | null>(null);
  const voice = useMemo(() => new Voice((w) => {
    setCaption(w);
    if (captionTimer.current !== null) window.clearTimeout(captionTimer.current);
    if (w) captionTimer.current = window.setTimeout(() => setCaption(null), 7000);
  }), []);
  const rehearsal = useRef<SessionRun | null>(null);
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const liveCanvas = useRef<HTMLCanvasElement>(null);
  const liveScale = useRef(1);
  const object = useRef<ObjectName>(OBJECT_NAMES[Math.floor(Math.random() * OBJECT_NAMES.length)]!);

  useEffect(() => { voice.enabled = voiceOn; }, [voice, voiceOn]);

  // ---------- settings kept on this computer (spec section 16) ----------------------------
  const [settings, setSettingsState] = useState<SettingsData>(DEFAULT_SETTINGS);
  const applySettings = useCallback((s: SettingsData) => {
    setSettingsState(s);
    prefs.extraTime = s.extraTime;
    document.documentElement.classList.toggle('larger-text', s.largerText);
    setSoundMode(s.soundMode); sound.setMode(s.soundMode);
    setVolume(s.volume); sound.setVolume(s.volume / 100);
    setVoiceOn(s.voiceOn);
  }, [sound]);
  useEffect(() => { void window.keepstill.getSettings().then(applySettings); }, [applySettings]);
  const changeSettings = useCallback(async (s: SettingsData) => {
    applySettings(await window.keepstill.setSettings(s));
  }, [applySettings]);
  useEffect(() => {
    if (screen !== 'home') { setLimitNote(false); return; }
    consent.current = false;
    rehearsal.current = null;
    setTesting(false);
    setSensing({ state: 'stopped', reason: 'stop' });
    setAttempts([]);
    setSnap(null);
    setSoundSet(false);
    setCaption(null);
    setProblem(null);
    pictures.onLive = null;
  }, [screen, pictures]);
  return {
    limitNote, setLimitNote, screen, setScreen, kind, setKind, length, setLength, bodyLength, setBodyLength,
    holdSeconds, setHoldSeconds, pattern, setPattern, watch, setWatch, testing, setTesting,
    consent, keyProblem, setKeyProblem, creditsOut, setCreditsOut, soundSet, setSoundSet, sensing,
    setSensing, problem, setProblem, caption, setCaption, snap, setSnap, attempts,
    setAttempts, soundMode, setSoundMode, volume, setVolume, voiceOn, setVoiceOn, pictures,
    sound, voice, rehearsal, screenRef, liveCanvas, liveScale, object, settings,
    setSettingsState, applySettings, changeSettings,
  };
}
export type PracticeState = ReturnType<typeof usePracticeState>;
