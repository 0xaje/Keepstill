// Settings (spec section 16): the Presage key and a reset for the sound settings.
// The key never comes into this page. Main reads it from the clipboard and only says whether one is saved.

import { useEffect, useRef, useState } from 'react';
import type { KeySaveResult, KeyStatus, Settings as SettingsData } from '../shared/messages.ts';

const SAVE_PROBLEM: Record<Exclude<KeySaveResult, { ok: true }>['problem'], string> = {
  empty: 'The clipboard is empty. Copy your Presage key first, then try again.',
  not_a_key: "What's on the clipboard doesn't look like a key. Copy only the key itself, with no spaces, then try again.",
  no_secure_storage: "Windows secure storage isn't available, so the key can't be saved safely here.",
};

function statusWords(s: KeyStatus): string {
  if (s.unreadable) return "A key was saved before, but Windows can't open it any more. Please save your key again.";
  if (s.source === 'saved') return "A Presage key is saved in this computer's secure storage.";
  if (s.source === 'env') return 'Keepstill is using a key from the .env file in its folder. You can save one here instead.';
  return 'No Presage key is saved yet.';
}

export function Settings({ settings, onChange, onDeleteAll, onBack }: {
  settings: SettingsData; onChange: (s: SettingsData) => void; onDeleteAll: () => void; onBack: () => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const toggle = (k: 'largerText' | 'extraTime' | 'voiceOn' | 'keepPictures') => (e: { target: { checked: boolean } }) =>
    onChange({ ...settings, [k]: e.target.checked });
  const [status, setStatus] = useState<KeyStatus | null>(null);
  const [message, setMessage] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
    void window.keepstill.keyStatus().then(setStatus);
  }, []);

  const save = async () => {
    setBusy(true);
    const r = await window.keepstill.saveKeyFromClipboard();
    setBusy(false);
    if (r.ok) {
      setMessage('Key saved. The clipboard has been cleared.');
      setStatus(await window.keepstill.keyStatus());
    } else {
      setMessage(SAVE_PROBLEM[r.problem]);
    }
  };

  const remove = async () => {
    setConfirmRemove(false);
    setStatus(await window.keepstill.removeKey());
    setMessage('The saved key was removed.');
  };

  return (
    <main className="screen narrow settings">
      <h1 className="title" ref={heading} tabIndex={-1}>Settings</h1>

      <section aria-labelledby="key-h">
        <h2 id="key-h">Presage key</h2>
        <p>Keepstill needs a Presage key to read your movement. {status ? statusWords(status) : 'Checking…'}</p>
        <ol className="steps">
          <li>Copy your key from your Presage developer account.</li>
          <li>Choose <strong>Save key from clipboard</strong>.</li>
        </ol>
        <p className="quiet small">
          The key is never shown on screen. Keepstill reads it from the clipboard, saves it encrypted so only your
          Windows account can read it, then clears the clipboard.
        </p>
        <div className="actions">
          <button type="button" className="primary" disabled={busy || status?.canSave === false} onClick={() => void save()}>
            Save key from clipboard
          </button>
          {status?.source === 'saved' && !confirmRemove && (
            <button type="button" onClick={() => setConfirmRemove(true)}>Remove saved key</button>
          )}
        </div>
        {confirmRemove && (
          <div className="confirm" role="group" aria-label="Remove the saved key?">
            <p>Remove the saved key? You can save it again later.</p>
            <div className="actions">
              <button type="button" onClick={() => void remove()}>Remove</button>
              <button type="button" onClick={() => setConfirmRemove(false)}>Keep it</button>
            </div>
          </div>
        )}
        <p role="status" className="message">{message}</p>
      </section>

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
