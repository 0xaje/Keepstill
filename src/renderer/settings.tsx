import { useEffect, useRef, useState } from 'react';
import { type Settings as SettingsData } from '../shared/messages.ts';
import { KeySettings } from './KeySettings.tsx';

export function Settings({ settings, onChange, onDeleteAll, onBack }: {
  settings: SettingsData; onChange: (s: SettingsData) => void; onDeleteAll: () => void; onBack: () => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const toggle = (k: 'largerText' | 'extraTime' | 'voiceOn' | 'keepPictures') => (e: { target: { checked: boolean } }) =>
    onChange({ ...settings, [k]: e.target.checked });
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  return (
    <main className="screen narrow settings">
      <h1 className="title" ref={heading} tabIndex={-1}>Settings</h1>

      <KeySettings />

      <section aria-labelledby="display-h">
        <h2 id="display-h">Display and time</h2>
        <label className="check"><input type="checkbox" checked={settings.largerText} onChange={toggle('largerText')} /> Larger text</label>
        <label className="check"><input type="checkbox" checked={settings.extraTime} onChange={toggle('extraTime')} /> Extra time: longer pauses between pictures and longer rests between holds</label>
      </section>

      <section aria-labelledby="sound-h">
        <h2 id="sound-h">Sound and voice</h2>
        <fieldset className="choice-row">
          <legend>Scanner sound</legend>
          {(['full', 'soft', 'silent'] as const).map((m) => (
            <label key={m} className="check">
              <input type="radio" name="sound-mode" checked={settings.soundMode === m} onChange={() => onChange({ ...settings, soundMode: m })} />
              {m === 'full' ? ' Full' : m === 'soft' ? ' Soft' : ' No sound'}
            </label>
          ))}
        </fieldset>
        <label className="check"><input type="checkbox" checked={settings.voiceOn} onChange={toggle('voiceOn')} /> Spoken instructions (captions are always shown)</label>
      </section>

      <section aria-labelledby="data-h">
        <h2 id="data-h">Your data</h2>
        <label className="check"><input type="checkbox" checked={settings.keepPictures} onChange={toggle('keepPictures')} /> Keep my pictures on this computer, so I can look back at them</label>
        <p className="quiet small">Off by default. Only the finished practice pictures are kept, never video or camera data. Turning this off deletes the kept pictures.</p>
        {!confirmDelete ? (
          <button type="button" onClick={() => setConfirmDelete(true)}>Delete everything</button>
        ) : (
          <div className="confirm" role="alertdialog" aria-labelledby="del-q2">
            <p id="del-q2">Delete every kept picture, movement record and setting? This cannot be undone. Your saved Presage key is kept; remove it above.</p>
            <div className="actions">
              <button type="button" onClick={() => { setConfirmDelete(false); onDeleteAll(); }}>Delete everything</button>
              <button type="button" onClick={() => setConfirmDelete(false)}>Keep everything</button>
            </div>
          </div>
        )}
      </section>

      <div className="actions">
        <button type="button" onClick={onBack}>Back</button>
      </div>
    </main>
  );
}
