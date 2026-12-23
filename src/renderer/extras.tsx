// Contact sheet (spec feature 17) and learn cards (spec feature 19).

import { useEffect, useRef, useState } from 'react';
import { OBJECT_LABELS, type ObjectName } from '../core/picture/objects.ts';
import type { SavedPicture } from '../shared/messages.ts';

/** The five learn cards, word for word from spec section 6. To be reviewed by a radiographer before release. */
export const LEARN_CARDS: { title: string; body: string }[] = [
  { title: 'It is loud.', body: 'Scanners knock and buzz. Your clinic will give you ear protection.' },
  { title: 'There are gaps.', body: 'Scans come in parts, with short pauses between them.' },
  { title: 'You can call for help.', body: 'You will normally be given a button or bulb to squeeze.' },
  { title: 'Breathing instructions differ.', body: 'Follow the words used on the day.' },
  { title: 'Ask your clinic about safety.', body: 'Tell them about metal, implants, pregnancy, health conditions and fears. Keepstill does not check any of these.' },
];

export function Learn({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [i]);
  const card = LEARN_CARDS[i]!;
  const last = i === LEARN_CARDS.length - 1;
  return (
    <main className="screen narrow learn">
      <p className="quiet" aria-hidden="true">What to expect · {i + 1} of {LEARN_CARDS.length}</p>
      <section className="learn-card" aria-roledescription="card" aria-label={`Card ${i + 1} of ${LEARN_CARDS.length}`}>
        <h1 className="title" ref={heading} tabIndex={-1}>{card.title}</h1>
        <p className="lead">{card.body}</p>
      </section>
      <div className="dots" aria-hidden="true">{LEARN_CARDS.map((_, k) => <span key={k} className={k === i ? 'on' : ''} />)}</div>
      <div className="actions">
        <button type="button" className="primary" onClick={() => (last ? onDone() : setI(i + 1))}>{last ? 'Done' : 'Next'}</button>
        {i > 0 && <button type="button" onClick={() => setI(i - 1)}>Back</button>}
        {!last && <button type="button" onClick={onDone}>Leave</button>}
      </div>
      <p className="quiet small">General facts only, not medical advice. Your clinic's instructions come first.</p>
    </main>
  );
}

function when(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

function objectName(o: string): string {
  return OBJECT_LABELS[o as ObjectName] ?? 'Practice picture';
}

export function ContactSheet({ onBack, onSettings }: { onBack: () => void; onSettings: () => void }) {
  const [items, setItems] = useState<SavedPicture[] | null>(null);
  const [open, setOpen] = useState<SavedPicture | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
    void window.keepstill.listPictures().then(setItems);
  }, []);

  if (open) {
    return (
      <main className="screen narrow sheet-open">
        <h1 className="title" ref={heading} tabIndex={-1}>{objectName(open.object)}, {when(open.savedAt)}</h1>
        <img src={open.png} className="sheet-large" alt={`Saved practice picture of a ${objectName(open.object).toLowerCase()}, ${open.moments === 1 ? 'one movement' : `${open.moments} movements`}${open.demo ? ', from the SIMULATED demo' : ''}.`} />
        <div className="actions"><button type="button" className="primary" onClick={() => setOpen(null)}>Back to saved pictures</button></div>
      </main>
    );
  }

  return (
    <main className="screen sheet">
      <h1 className="title" ref={heading} tabIndex={-1}>Saved pictures</h1>
      {items === null && <p role="status">Loading.</p>}
      {items && items.length === 0 && (
        <div>
          <p>Your saved pictures will appear here.</p>
          <p className="quiet">Keeping pictures is off unless you turn it on in Settings.</p>
          <div className="actions"><button type="button" onClick={onSettings}>Open Settings</button></div>
        </div>
      )}
      {items && items.length > 0 && (
        <ul className="sheet-grid">
          {items.map((it) => (
            <li key={it.id}>
              <button type="button" className="sheet-item" onClick={() => setOpen(it)}
                aria-label={`Open ${objectName(it.object)}, ${when(it.savedAt)}, ${it.moments === 1 ? 'one movement' : `${it.moments} movements`}${it.demo ? ', demo' : ''}`}>
                <img src={it.png} alt="" />
                <span>{objectName(it.object)}{it.demo ? ' · demo' : ''}</span>
                <span className="quiet small">{when(it.savedAt)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="actions"><button type="button" onClick={onBack}>Back</button></div>
    </main>
  );
}
