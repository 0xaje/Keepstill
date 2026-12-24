# Signal processing decisions

### 21 Dec 2026: SDK runs outside the interface process
Presage's stock Electron recipe creates the SDK in the renderer and passes the API key there. Our rules say the interface never receives the key. So the SDK runs in its own Node process with `useCamera()`, which the SDK supports. Cost: the camera preview for the Position screen needs another route (stage 2). Proposed by Claude; to confirm with the user at stage 2.

### 21 Dec 2026: Stage 0 holds split to respect the 8-hold limit
SPEC section 22 asks for 20 holds in two sittings; section 7 caps a session at 8. The probe refuses more than 8, so the 20 holds run as 7 + 7 + 6. Hold lengths limited to 5, 8 or 10 s. Proposed by Claude.

### 21 Dec 2026: Stage 0 analysis rules (proposed, awaiting approval)
"Seen" = measured step at least half the true step. "Told apart" = one threshold sorts at least 90% correctly. Early breath "marked" = detected 0.5 s before to 3 s after the cue. A hold is "not seen" on a trace gap over 300 ms or a camera problem (other than movement) over 20% of the hold.

### 21 Dec 2026: Head shift = movement of the stable points' centre
Similarity fit (shift, tilt, size) from the spec's stable points; the reported shift is the centre's movement, converted with an 11.7 mm iris. Falls back to pixels, clearly labelled, if iris points are missing.

### 22 Dec 2026: The challenge rules override everything (user)
Every conflict is settled by the official challenge rules and the tools they name. Rulings so far are in `docs/COMPLIANCE.md`:
credits cover only prior work and code we actually use (so no related products are named); the post follows the official
template headings exactly; the repository must be public at submission (created only with the user's approval).

### 22 Dec 2026: Breathing rate is requested and shown live (user)
The challenge names breathing rate as a live signal, and judges check live signals in the repo and video. Keepstill requests
`BREATHING_RATE` alongside face points and chest breathing, and shows the live number on the Test page and beside the chest
trace. It is never interpreted, compared or scored. Stage 0 requests it by default; `--no-rate` exists only to record
whether the chest `stable` flag depends on it.

### 22 Dec 2026: Shifts in frequency space, transforms cached by tilt and stretch
The spec redraws and transforms the object for every new pose. A shift gives exactly the same result applied as a phase
change in frequency space (the shift theorem), with no redraw, so shifts are free and sub-pixel exact. Tilt and breathing
stretch still redraw; their transforms are cached in steps of 0.1 degree and 0.001 (SPEC: reuse transforms for repeated
poses). Undo rebuilds take 9 to 20 ms. FFT from fft.js 4.0.4 (MIT), the spec's "small tested library".

### 22 Dec 2026: Moments from line poses
A moment starts when a line's pose leaves the settled pose by more than the still limit (starting values 0.5 mm,
0.3 degree, 0.004 stretch) and ends when it returns or settles in a new position for 3 lines. Moments within 6 lines
(about 1 s) merge. Undo gives the moment's lines the pose just before it and removes a lasting slip from every later line.
Breathing below the still limit is not a moment, so undo leaves it.

### 22 Dec 2026: Build mode (user, Prompt 2)
Keep building stage after stage, record decisions here, report after each stage. Git stays local until the user chooses.

### 22 Dec 2026: Judge holds only when Presage marks the trace reliable; record the belly trace (approved by the user)
- Run 2 (8 s holds) went wrong where Presage marked the trace unreliable (0 to 44%); correct results came at 100%.
  A hold is now judged only when at least 80% of the judged trace is marked reliable; otherwise "not seen (unsure)".
  80% is a starting value, not proven.
- "Not seen" counts against the 18-of-20 goal, so the rule cannot pass by refusing to judge.
- The probe also requests ABDOMEN_BREATHING, a second real Presage signal, and the analysis reports chest and belly
  side by side. Next holds go back to 5 s (user approved).
- Not proven: none of this counts until a fresh run confirms it.

### 22 Dec 2026: Breath-hold rule changed to fit the real chest trace (approved by the user)
- The spec rule (settle 1.5 s, 2 s window, raw range: held under 30%, breath over 45%) marked all 7 real holds as a
  breath at 3.5 s. The real trace arrives about 1 s late and is filtered, so a held breath slides back toward zero.
- New rule in `src/core/breathing/breaths.ts`: read the trace 1 s late, wait 2 s more, then in every 2 s window remove
  the straight-line slide and measure what is left ("wobble"). Kept only if every window is under 30% of a normal
  breath. Breath if any window is over 45%. Anything else is "not seen (unclear)", never "kept".
- This reverses the earlier choice not to remove drift. A breath bends the line, so it survives; tested in SIMULATED
  traces (a breath on top of a slide is still marked).
- On the run it was tuned on: 5 of 6 kept, 1 unclear, 1 breath; 0 false keeps in 111 pretend holds during normal
  breathing. It counts only once new runs confirm it. Next runs use 8 s holds (user approved) for more judged time.
- Cost: a breath that breaks a hold shows up to about 3 s after it starts.

### 22 Dec 2026: Camera jitter is measured apart from head drift
- The first still run gave 6.4 mm when measured from the starting position, because the head drifted slowly. Camera
  jitter is now the smoothed position minus its own 1 s average (0.45 mm on that run). Drift is reported separately.
  The spec's goal is about the camera, so jitter decides go/no-go. A SIMULATED test covers drift without jitter.

### 22 Dec 2026: Findings from the first live run (proposed responses)
- Chest must be in view for every rehearsal, because Presage stops face points while the chest is not visible. The position
  guide will frame head, shoulders and chest for head scans too (the spec only required the chest for body scans).
- Breathing rate is shown only when Presage marks it stable; otherwise the screen says it is still measuring. Hold
  judgement does not depend on the stable flag (it uses gaps and camera status).
- Stop will end the sensing process itself, so the operating system frees the camera at once, instead of waiting for the
  SDK's own stop (668 ms measured). To be measured in stage 2.

### 21 Dec 2026: Project documents layout
`AGENTS.md`, `CLAUDE.md` and `README.md` at the root; `SPEC`, `PROGRESS`, `DECISIONS` in `docs/`, matching SPEC section 23.
