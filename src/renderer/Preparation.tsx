import { type SensingState } from '../shared/messages.ts';
import { type Snapshot } from './rehearsal.ts';
import { BreathingLine } from './sessionDetails.tsx';

export function Preparation({ snap, sensing, onPositioned, onHeadInstead }: { snap: Snapshot; sensing: SensingState; onPositioned: () => void; onHeadInstead: () => void }) {
  if (snap.stage === 'position') {
    return (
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
  }
    return (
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
}
