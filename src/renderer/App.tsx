// The head rehearsal journey (spec sections 5 and 18).

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { STILL_POSE } from '../core/picture/engine.ts';
import { GRID, OBJECT_NAMES, type ObjectName } from '../core/picture/objects.ts';
import {
  clockTime, HEAD_LENGTHS, HEAD_PLANS, markMoments, type HeadLength, type PartSound,
} from '../core/session/rehearsal.ts';
import { errorWords } from '../core/session/wording.ts';
import type { SensingState } from '../shared/messages.ts';
import { drawPicture, picturePng, Pictures } from './pictures.ts';
import { Rehearsal, type SessionRun, type Snapshot } from './rehearsal.ts';
import { BodyRehearsal } from './bodyRehearsal.ts';
import {
  BODY_LENGTHS, BODY_LIMITS, BODY_PLANS, HOLD_CHOICES, linesPerHold, markBodyMoments,
  type BodyLength, type HoldPattern, type HoldSeconds,
} from '../core/session/body.ts';
import { analyse, Compare, Explore, PictureFrame, pictureLabel, Reveal, type Attempt } from './results.tsx';
import { ScannerSound, type SoundMode } from './sound.ts';
import { Settings } from './settings.tsx';
import { DemoRun } from './demoRun.ts';
import { prefs } from './prefs.ts';
import { ContactSheet, Learn } from './extras.tsx';
import { DEFAULT_SETTINGS, type Settings as SettingsData } from '../shared/messages.ts';
import { TestPage } from './TestPage.tsx';
import { Voice } from './voice.ts';

type Screen =
  | 'home' | 'choose' | 'safety' | 'consent' | 'session' | 'sound'
  | 'stopped' | 'rest' | 'problem' | 'working' | 'reveal' | 'explore' | 'compare' | 'test' | 'settings' | 'learn' | 'sheet';

/** Screens where the camera may be on: Space and Esc stop everything here. */
const LIVE: Screen[] = ['session', 'sound'];

export function App() {
  // '#check-sound' opens the sound screen directly, for the developer self-check only.
  const [screen, setScreen] = useState<Screen>(location.hash === '#check-sound' ? 'sound' : 'home');
  const [kind, setKind] = useState<'head' | 'body'>('head');
  const [length, setLength] = useState<HeadLength>('short');
  const [bodyLength, setBodyLength] = useState<BodyLength>('short');
  const [holdSeconds, setHoldSeconds] = useState<HoldSeconds>(BODY_PLANS.short.holdSeconds);
  const [pattern, setPattern] = useState<HoldPattern>('out');
  const [watch, setWatch] = useState(false);
  const [safetySeen, setSafetySeen] = useState(false);
  const [consented, setConsented] = useState(false);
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

  // ---------- stop: from any state, sound, voice, picture and camera end at once ----------

  const stopAll = useCallback(() => {
    rehearsal.current?.stop();
    sound.stopAll();
    voice.stop();
    void window.keepstill.stop();
  }, [sound, voice]);

  const stopPressed = useCallback(() => {
    stopAll();
    voice.say('Stopped. Take your time.');
    setScreen('stopped');
  }, [stopAll, voice]);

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

  // ---------- journey steps -----------------------------------------------------------------

  const finished = useCallback(async () => {
    const r = rehearsal.current;
    void window.keepstill.stop();
    if (!r || r.results.length === 0) { setScreen('home'); return; }
    setScreen('working');
    const scale = await pictures.scale(r.object);
    const head = r instanceof Rehearsal ? r : null;
    const body = r instanceof BodyRehearsal ? r : null;
    const demo = r instanceof DemoRun ? r : null;
    const limits = head?.limits ?? demo?.limits ?? { shiftLimitMm: 0.5, tiltLimitDeg: 0.3 };
    const parts = await analyse(pictures, r.object, r.results,
      (res) => (body ? markBodyMoments(res, linesPerHold(body.plan)) : markMoments(res, limits)));
    // Test switch only (main drops it otherwise): what the results show, for the hand check.
    const used: { shiftLimitMm: number; tiltLimitDeg: number; stretchLimit?: number } = body ? BODY_LIMITS : limits;
    parts.forEach((p, part) => window.keepstill.note({
      k: 'result', body: !!body, part, lineSeconds: p.result.lineSeconds, waitingMs: p.result.waitingMs, scanningMs: p.result.scanningMs,
      shiftLimitMm: used.shiftLimitMm, tiltLimitDeg: used.tiltLimitDeg, stretchLimit: used.stretchLimit ?? -1,
      poses: p.result.poses.flatMap((q) => [q.dxMm, q.dyMm, q.tiltDeg, q.stretch]),
      moments: p.moments.flatMap((m) => [m.startLine, m.endLine, m.atSeconds, m.sizeMm, m.tiltDeg]),
      order: p.order,
    }));
    setAttempts((prev) => [...prev, {
      number: prev.length + 1, object: r.object, kind: r.kind, scale, parts,
      partSeconds: head?.plan.partSeconds ?? demo?.partSeconds ?? 0,
      demo: !!demo,
      perHold: body ? linesPerHold(body.plan) : GRID,
      holdSeconds: body?.holdSeconds ?? 0,
    }]);
    rehearsal.current = null;
    voice.say(demo ? 'Here is the demo picture.' : 'Here is your picture.');
    setScreen('reveal');
    // Contact sheet (spec feature 17): only when the person turned it on in Settings.
    if (settings.keepPictures) {
      const attempt = { number: 0, object: r.object, kind: r.kind, scale, parts, partSeconds: 0, perHold: GRID, holdSeconds: 0, demo: !!demo };
      for (const p of parts) {
        const png = await picturePng(p.picture, scale, pictureLabel(attempt, p));
        await window.keepstill.keepPicture({ object: r.object, kind: r.kind, moments: p.moments.length, demo: !!demo }, png);
      }
    }
  }, [pictures, voice, settings.keepPictures]);

  const beginSession = useCallback(() => {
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
    if (!r) { beginSession(); return; }
    setProblem(null);
    void window.keepstill.start();
    r.position();
    setScreen('session');
  }, [beginSession, startDemo]);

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

  const tryAgain = useCallback(() => { beginSession(); }, [beginSession]);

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

  // ---------- screens -----------------------------------------------------------------------

  switch (screen) {
    case 'test':
      return <TestPage onBack={() => setScreen('home')} />;
    case 'home':
      return <Home pictures={pictures} onStart={() => setScreen('choose')} onTest={() => setScreen('test')} onSettings={() => setScreen('settings')} onDemo={startDemo}
        onLearn={() => setScreen('learn')} onSheet={() => setScreen('sheet')} />;
    case 'learn':
      return <Learn onDone={() => setScreen('home')} />;
    case 'sheet':
      return <ContactSheet onBack={() => setScreen('home')} onSettings={() => setScreen('settings')} />;
    case 'settings':
      return <Settings settings={settings} onChange={(s) => void changeSettings(s)} onDeleteAll={() => void deleteAll()} onBack={() => setScreen('home')} />;
    case 'choose':
      return (
        <Choose kind={kind} setKind={setKind} length={length} setLength={setLength} watch={watch} setWatch={setWatch}
          bodyLength={bodyLength} setBodyLength={(l) => { setBodyLength(l); setHoldSeconds(BODY_PLANS[l].holdSeconds); }}
          holdSeconds={holdSeconds} setHoldSeconds={setHoldSeconds} pattern={pattern} setPattern={setPattern}
          onContinue={() => setScreen(safetySeen ? (consented ? 'session' : 'consent') : 'safety')}
          onBack={() => setScreen('home')}
          onStartSession={consented && safetySeen ? beginSession : null} />
      );
    case 'safety':
      return <Safety onAgree={() => { setSafetySeen(true); setScreen(consented ? 'session' : 'consent'); if (consented) beginSession(); }} onLeave={() => setScreen('home')} />;
    case 'consent':
      return <Consent onCamera={() => { setConsented(true); beginSession(); }} onDemo={startDemo} onLeave={() => setScreen('home')} />;
    case 'sound':
      return (
        <SoundStep sound={sound} mode={soundMode} setMode={(m) => { setSoundMode(m); sound.setMode(m); }}
          volume={volume} setVolume={(v) => { setVolume(v); sound.setVolume(v / 100); }}
          voiceOn={voiceOn} setVoiceOn={setVoiceOn} voiceAvailable={voice.available}
          onDone={() => soundDone()} onSkip={() => soundDone('silent')} onStop={stopPressed} caption={caption} />
      );
    case 'session':
      return (
        <Session snap={snap} sensing={sensing} caption={caption} watch={watch || !!snap?.demo} canvasRef={liveCanvas}
          silent={soundMode === 'silent'} partSeconds={HEAD_PLANS[length].partSeconds}
          onHeadInstead={() => { stopAll(); setKind('head'); setScreen('choose'); }}
          onPositioned={positioned} onStop={stopPressed}
          onContinueNow={() => rehearsal.current?.continueNow()}
          onFinishEarly={() => { stopAll(); void finished(); }} />
      );
    case 'stopped':
      return <Stopped onRest={() => setScreen('rest')} onContinue={resume} onLeave={leave} caption={caption} />;
    case 'rest':
      return <Rest onContinue={resume} onLeave={leave} />;
    case 'problem':
      return <Problem words={problem ?? 'Something went wrong.'} onRetry={resume} onLeave={leave}
        finishedParts={rehearsal.current?.results.length ?? 0} onDemo={startDemo} canRetry={!creditsOut}
        onSettings={keyProblem ? () => { leave(); setScreen('settings'); } : null} />;
    case 'working':
      return <main className="screen centre"><p className="status" role="status">Developing your picture.</p></main>;
    case 'reveal':
      return <Reveal attempt={attempts.at(-1)!} onExplore={() => setScreen('explore')} onTryAgain={tryAgain} onLeave={leaveResults} />;
    case 'explore':
      return (
        <Explore attempt={attempts.at(-1)!} pictures={pictures} canCompare={attempts.length >= 2}
          onTryAgain={tryAgain} onCompare={() => setScreen('compare')} onLeave={leaveResults} onDeleteAll={() => void deleteAll()}
          onSoundOff={soundMode === 'silent' ? null : () => { setSoundMode('silent'); sound.setMode('silent'); setSoundSet(true); tryAgain(); }}
          onShorter={(kind === 'head' ? length === 'taster' : bodyLength === 'short') ? null
            : () => { if (kind === 'head') setLength('taster'); else { setBodyLength('short'); setHoldSeconds(BODY_PLANS.short.holdSeconds); } setScreen('choose'); }} />
      );
    case 'compare':
      return <Compare attempts={attempts} onTryAgain={tryAgain} onBack={() => setScreen('explore')} />;
  }
}

// ---------- Home ---------------------------------------------------------------------------

function Home({ pictures, onStart, onTest, onSettings, onDemo, onLearn, onSheet }: {
  pictures: Pictures; onStart: () => void; onTest: () => void; onSettings: () => void; onDemo: () => void; onLearn: () => void; onSheet: () => void;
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

function Choose({ kind, setKind, length, setLength, watch, setWatch, bodyLength, setBodyLength, holdSeconds, setHoldSeconds, pattern, setPattern, onContinue, onBack, onStartSession }: {
  kind: 'head' | 'body'; setKind: (k: 'head' | 'body') => void;
  length: HeadLength; setLength: (l: HeadLength) => void; watch: boolean; setWatch: (w: boolean) => void;
  bodyLength: BodyLength; setBodyLength: (l: BodyLength) => void;
  holdSeconds: HoldSeconds; setHoldSeconds: (s: HoldSeconds) => void;
  pattern: HoldPattern; setPattern: (p: HoldPattern) => void;
  onContinue: () => void; onBack: () => void; onStartSession: (() => void) | null;
}) {
  return (
    <main className="screen narrow">
      <h1 className="title">Choose a rehearsal</h1>
      <fieldset>
        <legend>Scan</legend>
        <label className="option"><input type="radio" name="kind" checked={kind === 'head'} onChange={() => setKind('head')} /> <span><strong>Head scan</strong> <span className="quiet">· keep your head still while a hidden picture builds</span></span></label>
        <label className="option"><input type="radio" name="kind" checked={kind === 'body'} onChange={() => setKind('body')} /> <span><strong>Body scan</strong> <span className="quiet">· hold your breath when asked; your chest movement builds the picture</span></span></label>
      </fieldset>
      {kind === 'head' ? (
        <fieldset>
          <legend>How long</legend>
          {HEAD_LENGTHS.map((l) => {
            const p = HEAD_PLANS[l];
            return (
              <label key={l} className="option">
                <input type="radio" name="length" checked={length === l} onChange={() => setLength(l)} />
                <span><strong>{p.label}</strong> <span className="quiet">· {p.parts === 1 ? 'one part' : `${p.parts} parts`} of {p.partSeconds} seconds, about {p.aboutMinutes} minutes in all</span></span>
              </label>
            );
          })}
        </fieldset>
      ) : (
        <>
          <fieldset>
            <legend>How long</legend>
            {BODY_LENGTHS.map((l) => {
              const p = BODY_PLANS[l];
              return (
                <label key={l} className="option">
                  <input type="radio" name="blength" checked={bodyLength === l} onChange={() => setBodyLength(l)} />
                  <span><strong>{p.label}</strong> <span className="quiet">· {p.parts === 1 ? 'one picture' : `${p.parts} pictures`}, {p.holdsPerPart} holds each, about {p.aboutMinutes} minutes in all</span></span>
                </label>
              );
            })}
          </fieldset>
          <fieldset>
            <legend>Breath-hold</legend>
            <label className="option"><input type="radio" name="pattern" checked={pattern === 'out'} onChange={() => setPattern('out')} /> <span>Hold after breathing out</span></label>
            <label className="option"><input type="radio" name="pattern" checked={pattern === 'in'} onChange={() => setPattern('in')} /> <span>Hold after breathing in</span></label>
            <p className="quiet small">Choose the one your clinic uses, if you know it.</p>
            <label className="option select">Each hold lasts{' '}
              <select value={holdSeconds} onChange={(e) => setHoldSeconds(Number(e.target.value) as HoldSeconds)}>
                {HOLD_CHOICES.map((h) => <option key={h} value={h}>{h} seconds</option>)}
              </select>
            </label>
            <p className="quiet small">You rest and breathe normally for at least 20 seconds between holds. Breathing early is always fine: the picture simply shows it.</p>
          </fieldset>
        </>
      )}
      <fieldset>
        <legend>During the scan</legend>
        <label className="option"><input type="radio" name="watch" checked={!watch} onChange={() => setWatch(false)} /> <span>A plain dark screen <span className="quiet">· closer to a real scan</span></span></label>
        <label className="option"><input type="radio" name="watch" checked={watch} onChange={() => setWatch(true)} /> <span>Watch the picture form</span></label>
      </fieldset>
      <p className="quiet small">Real scans are often longer. Ask your clinic how long yours will be.</p>
      <div className="actions">
        <button type="button" className="primary" onClick={onStartSession ?? onContinue}>Continue</button>
        <button type="button" onClick={onBack}>Back</button>
      </div>
    </main>
  );
}

// ---------- Before you start (spec section 15) ---------------------------------------------

function Safety({ onAgree, onLeave }: { onAgree: () => void; onLeave: () => void }) {
  return (
    <main className="screen narrow">
      <h1 className="title">Before you start</h1>
      <p>Keepstill is practice, not medical advice. It can't tell whether an MRI is safe for you or how your scan will go. Always follow your clinic's instructions.</p>
      <p>Stop if you feel dizzy, unwell or distressed.</p>
      <p>Skip the breath-holds if they are uncomfortable, or if a clinician has told you to avoid them.</p>
      <p>Sit on a stable chair with your head supported. Never use Keepstill in water, while driving or while standing.</p>
      <p>The noise can be loud. If loud sounds are uncomfortable for you, choose soft or silent sound in a moment.</p>
      <p className="quiet">If you feel very anxious about your scan, tell the clinic beforehand. Staff may be able to help.</p>
      <p className="quiet">Space, Esc or the Stop button end everything at once.</p>
      <div className="actions">
        <button type="button" className="primary" onClick={onAgree}>I understand</button>
        <button type="button" onClick={onLeave}>Leave</button>
      </div>
    </main>
  );
}

// ---------- Consent (spec section 16) --------------------------------------------------------

function Consent({ onCamera, onDemo, onLeave }: { onCamera: () => void; onDemo: () => void; onLeave: () => void }) {
  return (
    <main className="screen narrow">
      <h1 className="title">Before the camera turns on</h1>
      <p>Keepstill uses your camera to follow points on your face and the movement of your chest. This happens on your computer. Video is never saved.</p>
      <p>Presage software does the sensing. It contacts Presage to check your key and count usage. We turn its optional telemetry off.</p>
      <p>You can stop at any time. You can also try a demo with no camera.</p>
      <p><strong>You must be 18 or older.</strong></p>
      <div className="actions">
        <button type="button" className="primary" onClick={onCamera}>Turn on camera</button>
        <button type="button" onClick={onDemo}>Try without a camera</button>
        <button type="button" onClick={onLeave}>Leave</button>
      </div>
    </main>
  );
}

// ---------- Sound (spec section 12) ----------------------------------------------------------

function SoundStep({ sound, mode, setMode, volume, setVolume, voiceOn, setVoiceOn, voiceAvailable, onDone, onSkip, onStop, caption }: {
  sound: ScannerSound; mode: SoundMode; setMode: (m: SoundMode) => void; volume: number; setVolume: (v: number) => void;
  voiceOn: boolean; setVoiceOn: (v: boolean) => void; voiceAvailable: boolean;
  onDone: () => void; onSkip: () => void; onStop: () => void; caption: string | null;
}) {
  const [playing, setPlaying] = useState<PartSound | null>(null);
  const timer = useRef<number | null>(null);
  const play = (kind: PartSound) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    sound.sample(kind);
    setPlaying(kind);
    timer.current = window.setTimeout(() => { sound.quietPart(); setPlaying(null); }, 5000);
  };
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); sound.quietPart(); }, [sound]);
  return (
    <main className="screen narrow">
      <h1 className="title">Meet the sound</h1>
      <p><strong>Turn the volume down before using headphones.</strong></p>
      <p>A scanner knocks, buzzes and rattles. Play a sample and set a level that is comfortable. Keepstill can't measure how loud it is in your room.</p>
      <div className="actions">
        {(['knock', 'buzz', 'rattle'] as const).map((k) => (
          <button key={k} type="button" onClick={() => play(k)} aria-pressed={playing === k}>{playing === k ? `Playing ${k}` : `Play ${k}`}</button>
        ))}
      </div>
      <fieldset>
        <legend>Sound</legend>
        {(['full', 'soft', 'silent'] as const).map((m) => (
          <label key={m} className="option"><input type="radio" name="mode" checked={mode === m} onChange={() => setMode(m)} /> <span>{m === 'full' ? 'Full' : m === 'soft' ? 'Soft' : 'Silent, with a text cue instead'}</span></label>
        ))}
        <label className="option slider">Volume
          <input type="range" min={0} max={100} value={volume} onChange={(e) => setVolume(Number(e.target.value))} aria-valuetext={`${volume} percent`} />
        </label>
      </fieldset>
      <label className="option">
        <input type="checkbox" checked={voiceOn} onChange={(e) => setVoiceOn(e.target.checked)} disabled={!voiceAvailable} />
        <span>Spoken guide {voiceAvailable ? '' : '(no offline voice found on this computer)'} <span className="quiet">· captions are always shown</span></span>
      </label>
      <div className="actions">
        <button type="button" className="primary" onClick={onDone}>Sounds comfortable</button>
        <button type="button" onClick={onSkip}>Skip sound</button>
      </div>
      <Caption words={caption} />
      <button type="button" className="stop corner" onClick={onStop} aria-keyshortcuts="Escape">Stop</button>
    </main>
  );
}

// ---------- The live session: position, settle, scan, between ---------------------------------

function Session({ snap, sensing, caption, watch, canvasRef, silent, partSeconds, onPositioned, onStop, onContinueNow, onFinishEarly, onHeadInstead }: {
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
  else if (stage === 'position') {
    body = (
      <>
        <h1 className="title">Get in position</h1>
        <p className="instruction" role="status" aria-live="polite">{sensing.state !== 'running' ? 'Turning on the camera.' : snap.instruction}</p>
        <p className="quiet">Sit back, with your head supported if you can. Face the screen so the camera sees your face and shoulders.</p>
        <p className="quiet small">The camera picture is not shown. Follow the words.</p>
        <div className="actions">
          <button type="button" className="primary" onClick={onPositioned} disabled={!snap.steady}>{snap.steady ? 'Continue' : 'Hold steady for a moment'}</button>
        </div>
        {snap.positionMs > 60_000 && !snap.steady && (
          <div className="help" role="note">
            <h2>Still not working?</h2>
            <ul>
              <li>Put a lamp in front of you, not behind you.</li>
              <li>Sit about an arm's length from the camera, with your face in the middle.</li>
              <li>Make sure only you are in view.</li>
              <li>Close other apps that use the camera.</li>
            </ul>
          </div>
        )}
      </>
    );
  } else if (stage === 'settle') {
    body = (
      <>
        <h1 className="title">Settle</h1>
        <p className="instruction">{snap.body ? "Breathe normally. I'm learning how you breathe." : "Breathe normally. I'm learning how still you sit."}</p>
        <p className="countdown" aria-live="off">{snap.settleLeftMs > 0 ? Math.ceil(snap.settleLeftMs / 1000) : '…'}</p>
        <BreathingLine values={snap.chest} />
        <p className="quiet" role="status" aria-live="polite">{!snap.status.running ? `${snap.status.words} Settling waits until I can see you.` : snap.body && snap.settleLeftMs === 0 ? 'A few more breaths, so I know your normal breath.' : 'The scan starts by itself.'}</p>
        {snap.chestUnreadable && (
          <div className="help" role="note">
            <p>I can't read your breathing clearly. Make sure your chest and shoulders are in view, or try a head scan instead.</p>
            <div className="actions"><button type="button" onClick={onHeadInstead}>Try a head scan instead</button></div>
          </div>
        )}
      </>
    );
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

function Between({ snap, partSeconds, onContinueNow, onFinishEarly }: { snap: Snapshot; partSeconds: number; onContinueNow: () => void; onFinishEarly: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <>
      <h1 className="title">That part is finished.</h1>
      <p className="instruction">Move if you need to. Swallow, stretch, then settle back.</p>
      <p className="countdown" aria-live="off">{Math.ceil(snap.betweenLeftMs / 1000)}</p>
      <p className="quiet">Part {snap.partIndex + 2} of {snap.parts} starts by itself. {snap.body ? `It has ${snap.body.holds} holds.` : `It lasts ${partSeconds} seconds.`}</p>
      <div className="actions">
        <button ref={ref} type="button" className="primary" onClick={onContinueNow}>Continue now</button>
        <button type="button" onClick={onFinishEarly}>Finish early</button>
      </div>
    </>
  );
}

function Caption({ words }: { words: string | null }) {
  return <p className="caption" aria-live="polite">{words ?? ''}</p>;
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

// ---------- After a stop (spec section 15) -----------------------------------------------------

function Stopped({ onRest, onContinue, onLeave, caption }: { onRest: () => void; onContinue: () => void; onLeave: () => void; caption: string | null }) {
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

function Rest({ onContinue, onLeave }: { onContinue: () => void; onLeave: () => void }) {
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

function Problem({ words, onRetry, onLeave, onSettings, finishedParts, onDemo, canRetry }: { words: string; onRetry: () => void; onLeave: () => void; onSettings: (() => void) | null; finishedParts: number; onDemo: () => void; canRetry: boolean }) {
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
