import { HEAD_LENGTHS, HEAD_PLANS, type HeadLength } from '../core/session/rehearsal.ts';
import { BODY_LENGTHS, BODY_PLANS, HOLD_CHOICES, type BodyLength, type HoldPattern, type HoldSeconds } from '../core/session/body.ts';

export function Choose({ kind, setKind, length, setLength, watch, setWatch, bodyLength, setBodyLength, holdSeconds, setHoldSeconds, pattern, setPattern, onContinue, onBack, onStartSession }: {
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
