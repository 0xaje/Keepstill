import { HEAD_PLANS } from '../core/session/rehearsal.ts';
import { BODY_PLANS } from '../core/session/body.ts';
import { Compare, Explore, Reveal } from './results.tsx';
import { Settings } from './settings.tsx';
import { ContactSheet, Learn } from './extras.tsx';
import { TestPage } from './TestPage.tsx';
import { usePracticeState } from './practiceState.tsx';
import { useStop } from './useStop.tsx';
import { useResults } from './useResults.tsx';
import { useStart } from './useStart.tsx';
import { useActions } from './useActions.tsx';
import { Home } from './Home.tsx';
import { Choose } from './Choose.tsx';
import { Safety, Consent } from './Consent.tsx';
import { SoundStep } from './SoundStep.tsx';
import { Session } from './Session.tsx';
import { Stopped, Rest, Problem } from './Stopped.tsx';

export function App() {
  const state = usePracticeState();
  const { stopAll, stopPressed } = useStop(state);
  const { finished } = useResults(state);
  const { beginSession, startDemo, resume } = useStart(state, { stopAll, finished });
  const { leave, leaveResults, deleteAll, tryAgain, positioned, soundDone } = useActions(state, { stopAll, finished, beginSession, startDemo });
  const {
    screen, setScreen, kind, setKind, length, setLength, bodyLength, setBodyLength,
    holdSeconds, setHoldSeconds, pattern, setPattern, watch, setWatch, testing, setTesting,
    consent, keyProblem, creditsOut, setSoundSet, sensing, problem, caption, snap,
    attempts, setAttempts, soundMode, setSoundMode, volume, setVolume, voiceOn, setVoiceOn,
    pictures, sound, voice, rehearsal, liveCanvas, settings, changeSettings,
  } = state;
  // ---------- screens -----------------------------------------------------------------------

  switch (screen) {
    case 'test':
      return <TestPage onBack={() => setScreen('home')} />;
    case 'home':
      return <Home limitNote={state.limitNote} pictures={pictures} onStart={() => setScreen('choose')} onTest={() => { setTesting(true); setScreen('safety'); }} onSettings={() => setScreen('settings')} onDemo={startDemo}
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
          onContinue={() => setScreen('safety')}
          onBack={() => setScreen('home')}
          onStartSession={consent.current ? beginSession : null} />
      );
    case 'safety':
      return <Safety onAgree={() => setScreen('consent')} onLeave={() => setScreen('home')} />;
    case 'consent':
      return <Consent testing={testing} onCamera={() => { if (testing) { setScreen('test'); return; } consent.current = true; beginSession(); }} onDemo={() => { setTesting(false); startDemo(); }} onLeave={() => setScreen('home')} />;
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
          onHeadInstead={() => { setAttempts([]); stopAll(); setKind('head'); setScreen('choose'); }}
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
        onSettings={keyProblem ? () => { stopAll(); rehearsal.current = null; setAttempts([]); consent.current = false; setScreen('settings'); } : null} />;
    case 'working':
      return <main className="screen centre"><p className="status" role="status">Developing your picture.</p></main>;
    case 'reveal':
      return <Reveal attempt={attempts.at(-1)!} onExplore={() => setScreen('explore')} onTryAgain={tryAgain} onLeave={leaveResults} />;
    case 'explore':
      return (
        <Explore attempt={attempts.at(-1)!} pictures={pictures} canCompare={attempts.length >= 2}
          onTryAgain={tryAgain} onCompare={() => setScreen('compare')} onLeave={leaveResults} onDeleteAll={() => void deleteAll()}
          onSoundOff={soundMode === 'silent' ? null : () => { setSoundMode('silent'); sound.setMode('silent'); setSoundSet(true); tryAgain(); }}
          onShorter={attempts.at(-1)?.demo || (kind === 'head' ? length === 'taster' : bodyLength === 'short') ? null
            : () => { if (kind === 'head') setLength('taster'); else { setBodyLength('short'); setHoldSeconds(BODY_PLANS.short.holdSeconds); } setScreen('choose'); }} />
      );
    case 'compare':
      return <Compare attempts={attempts} onTryAgain={tryAgain} onBack={() => setScreen('explore')} />;
  }
}
