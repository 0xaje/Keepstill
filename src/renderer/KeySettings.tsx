import { useEffect, useState } from 'react';
import { type KeySaveResult, type KeyStatus } from '../shared/messages.ts';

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

export function KeySettings() {
  const [status, setStatus] = useState<KeyStatus | null>(null);
  const [message, setMessage] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {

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
  );
}
