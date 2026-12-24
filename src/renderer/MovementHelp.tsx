import { movedOften, MOVED_OFTEN_WORDS } from '../core/session/rehearsal.ts';
import type { Attempt } from './results.tsx';

type Action = (() => void) | null;
export function MovementHelp({ attempt, onSoundOff, onShorter }: {
  attempt: Attempt; onSoundOff: Action; onShorter: Action;
}) {
  return <>
        {attempt.parts.some((x) => movedOften(x.moments, x.result, { headSizes: attempt.kind !== 'body' })) && (onSoundOff || onShorter) && (
          <div className="help gentle" role="note">
            <p>{MOVED_OFTEN_WORDS}</p>
            <div className="actions">
              {onSoundOff && <button type="button" onClick={onSoundOff}>Try with the sound off</button>}
              {onShorter && <button type="button" onClick={onShorter}>Choose a shorter rehearsal</button>}
            </div>
          </div>
        )}
  </>;
}
