import { useEffect, useRef, useState } from 'react';
import { type PartSound } from '../core/session/rehearsal.ts';
import { ScannerSound, type SoundMode } from './sound.ts';
import { Caption } from './sessionDetails.tsx';

export function SoundStep({ sound, mode, setMode, volume, setVolume, voiceOn, setVoiceOn, voiceAvailable, onDone, onSkip, onStop, caption }: {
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
