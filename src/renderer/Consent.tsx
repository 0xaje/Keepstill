export function Safety({ onAgree, onLeave }: { onAgree: () => void; onLeave: () => void }) {
  return (
    <main className="screen narrow">
      <h1 className="title">Before you start</h1>
      <p>Keepstill is practice, not medical advice. It can't tell whether an MRI is safe for you or how your scan will go. Always follow your clinic's instructions.</p>
      <p>Stop if you feel dizzy, unwell or distressed.</p>
      <p>Skip the breath-holds if they are uncomfortable, or if a clinician has told you to avoid them.</p>
      <p>Sit on a stable chair with your head supported. Never use Keepstill in water, while driving or while standing.</p>
      <p>The noise can be loud. If loud sounds are uncomfortable for you, choose soft or silent sound in a moment.</p>
      <p className="quiet">If you feel very anxious about your scan, tell the clinic beforehand. Staff may be able to help.</p>
      <p className="quiet">Press Esc or Stop to end the session. During a scan, Space also stops it.</p>
      <div className="actions">
        <button type="button" className="primary" onClick={onAgree}>I understand</button>
        <button type="button" onClick={onLeave}>Leave</button>
      </div>
    </main>
  );
}

// ---------- Consent (spec section 16) --------------------------------------------------------

export function Consent({ testing, onCamera, onDemo, onLeave }: { testing: boolean; onCamera: () => void; onDemo: () => void; onLeave: () => void }) {
  return (
    <main className="screen narrow">
      <h1 className="title">Before the camera turns on</h1>
      <p>Keepstill uses your camera to follow points on your face and the movement of your chest. This happens on your computer. Video is never saved.</p>
      <p>Presage software does the sensing. The SDK checks your key and counts usage. Presage may receive measurements under its terms. Optional telemetry is off.</p>
      <p>You can stop at any time. You can also try a demo with no camera.</p>
      <p><strong>You must be 18 or older.</strong></p>
      <div className="actions">
        <button type="button" className="primary" onClick={onCamera}>{testing ? 'Continue to live test' : 'Turn on camera'}</button>
        <button type="button" onClick={onDemo}>Try without a camera</button>
        <button type="button" onClick={onLeave}>Leave</button>
      </div>
    </main>
  );
}

// ---------- Sound (spec section 12) ----------------------------------------------------------
