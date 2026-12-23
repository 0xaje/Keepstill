# Decisions

Newest last. Each entry: what, why, and who decided.

### 23 Dec 2026: Repeated face points count as "not seen"
Live test 23 Dec: the person stood up and left during a body scan. Presage went on sending face points 30 times a second
for 35 s, with camera code 0 ("fine"), but the head position was exactly the same in every frame (1,040 frames). The
app took that as a face, said "Seeing you again" after a 2 s blip and carried on with breath commands with nobody there.
A real face never repeats: across 10,402 frames of a still person today, the longest exact repeat was 5 frames.
The sensing process now holds back poses once the same position repeats for 15 frames (about half a second), so head
and body scans wait exactly as when the face is lost. Replayed on every saved run: it fires only in today's away
period (from 0.4 s after the repeat began) and in one earlier run with a long repeat; never on a person at the camera.

### 23 Dec 2026: The movement offer ignores tiny moments; only the biggest says "most"
Live run 23 Dec: a very still scan (limit 0.80 mm) had 8 moments, all about 1 mm or less, which crossed "10 a minute"
and showed "Some movement is hard to control". That is the wrong message for a still person. Head scans now count only
moments shown as about 2 mm or more, or a tilt of 1 degree or more. Re-checked on the 4 saved scans of that session:
the offer no longer appears on any of them. Also, of the three biggest moments only the first says "changed the
picture most"; the next two say "one of the bigger changes" (three said "most" before, next to a sentence naming one).

### 23 Dec 2026: A Windows download, built without new tools
Judges should not need Node.js. `scripts/package-win.mjs` copies the Electron runtime already installed, puts the built
app and only the run-time packages beside it (Presage SDK for Windows, koffi trimmed to Windows x64, protobufjs), and
zips it. No installer and no code signing: an unsigned zip avoids new downloads and costs. Presage's terms 29.1 allow
distributing the SDK inside our app; terms 30(b) and 30(g) are met by `docs/PRIVACY.md` and the new `docs/TERMS.md`,
which ship in the zip.

### 23 Dec 2026: Public repository, and what stays local (the user's decision)
Code and the needed docs go to https://github.com/0xaje/Keepstill. The video plan, the draft post, screen recordings,
session recordings, `.env` and generated images stay on this computer only. The video will be one live recording with the
real SDK, made by the user and edited afterwards; no demo-mode footage.

### 23 Dec 2026: Build everything now (the user's instruction)
The user asked to finish the whole product at once. Built: the no-camera demo (SIMULATED, spec feature 15), learn
cards, Save picture, saved pictures (contact sheet, opt-in), all spec settings (larger text, extra time, no sound,
no voice), reduced motion, and a scripted keyboard-only run. Release docs drafted. Nothing published.

### 23 Dec 2026: A sudden shift that stays is never dropped as too short
The 150 ms minimum (to drop jitter spikes) also dropped a real slip completed within one picture line. Moments where
the person ended up somewhere new are now always kept. Found by the demo's test; live runs re-checked.

### 23 Dec 2026: Key storage uses Electron's async safeStorage
The sync calls are deprecated. The key saved on 22 Dec with them could not be opened afterwards (Windows refused to
decrypt it; the `.env` fallback kept scans working). Settings now says when a saved key cannot be opened and asks to
save it again. Saving and reading back across a restart was tested with a made-up key.

### 23 Dec 2026: Talking is not shown (decided by me at the user's request)
The user was silent through a taster head scan, and the saved record shows Presage TALKING reporting talking
through most of it, in unbroken runs up to 8 s. No threshold makes that honest, and talking never changed the
picture. So the results no longer show talking (one switch, `SHOW_TALKING` in results.tsx). TALKING is still
requested and saved by the test switch, so it can be studied. Spec section 9 updated.

### 22 Dec 2026: Talking is a strict hint
A silent live run was shown as 45 s of talking. Presage TALKING gives short false bursts, so the timeline shows only
unbroken runs of at least 1.5 s, worded "Possible talking", as a hint (spec section 9 already calls it a hint).

### 22 Dec 2026: Presage key in Settings, saved from the clipboard (chosen by the user)
The spec keeps the key in the system's secure storage, set in Settings; the working rule said `.env` only. The user chose
the Settings screen. To keep rule 7 (no key in the interface process), the page has no key text box: main reads the
key from the clipboard, checks its shape, encrypts it with Electron safeStorage (Windows DPAPI, only this Windows user
can decrypt it) into the app's own folder, and clears the clipboard. The page only learns saved / .env / none. A `.env`
key stays as a developer fallback; a saved key wins.

### 22 Dec 2026: Stage 5 shape (results)
- Spec section 14's "Breath-holds seen: 3 of 4 holds kept" is not shown, because a yes-or-no hold verdict was
  ruled out (decision 22 Dec, stage 0 evidence). Body results describe chest movement per hold instead.
- Movement moments follow the spec in seconds, not lines: grouped within 1 s, kept when 150 ms or longer.
- Body moments: lines above the limit measured from the hold's baseline, joined to one per hold. The head
  rule (steps between settled positions) turned a smooth breath into single-line steps.
- Settled position (hand check, live run 22 Dec): the head counts as settled only after half a second
  within half the limits. Movement size is measured from where the person was settled. Movement that
  never passes the limit within one second is shown as "Slow drift", not as a sudden movement.
- Talking uses Presage TALKING. It is shown on the timeline and in the table, never changes the picture.
  If the SDK refuses TALKING, sensing starts without it and the timeline shows no talking.
- The test switch also saves head pose (derived numbers, never face points), talking and what the results
  screen showed, so `scripts/hand_check.py` can recompute the numbers.

### 22 Dec 2026: Body hold window and mark limit changed from the spec (approved by the user)
- Evidence: the user's held-still run with the numbers-only test switch (PROGRESS, stage 4). With the spec values
  the app marked 7 movements in 4 still holds.
- Lines are now collected from 2.5 s after "Now hold" (spec: 1.5 s) to 0.5 s before the hold ends, read 1 s late.
  An 8 s hold gives 5 s of lines, a 5 s hold 2 s.
- A body moment is marked above 45% of a normal breath (spec: 30%); 45% is the breath share of the approved hold
  rule. The picture still moves by every amount.
- Marks in one hold are joined into one moment that runs to the end of the hold when the chest ended up somewhere
  new, so one breath gives one mark and Undo repairs the whole hold.
- `npm run replay-body <file>` replays a saved record through the real body code.

### 22 Dec 2026: Numbers-only test switch for the body scan (approved by the user)
- `scripts/record-body.ps1` sets KEEPSTILL_RECORD=1. Main then saves chest values, quality codes and hold times
  to recordings/ (git-ignored). No video, no face points, no key. Off by default; the interface cannot turn it on.
- Purpose: check whether body-scan marks match a known breath without relying on memory.

### 22 Dec 2026: Stage 4 shape (body scan)
- Lines are collected only during breath-holds: 64 lines per hold, 4 holds per picture. Between holds the scan rests.
- Each hold is read from the chest trace 1 s late (measured delay), starting 1.5 s after "Now hold" (spec section 10).
- The trace's straight-line slide during a hold is removed before it moves the picture, so a still hold is not
  blurred by the filter. A real breath is a bump, not a straight line, so it still shows. Same detrending as the
  approved hold rule.
- One normal breath moves the picture 6 mm and makes it 1% taller (starting values from stage 2). Movement over
  30% of a normal breath is marked on the timeline as "Chest moved in hold 2, about 6 seconds in".
- A hold with a gap in the trace over 0.4 s is "not seen": it is done again after a rest, within the limit of 8 holds.
- If no normal breath is found after 90 s of settling, the person is offered a head scan instead (spec section 17).
- The safety screen now includes the spec's line about skipping breath-holds.

### 22 Dec 2026: Stage 3 shape
- Each part of a rehearsal is its own picture of one hidden object. The reveal shows each part; Try again keeps the same object so attempts can be compared.
- Still limit = 3 x camera jitter learned while settling (floor 0.5 mm and 0.3 degrees, ceiling 2 mm). Starting values.
  Changed after the user's two live runs (9 and 11 movements, most under 1 mm): jitter is now the 95th percentile of wobble, the same measure as the stage 0 jitter test, instead of 1.5 x the median. This raises the limit for the same camera.
- Pause between parts: 15 s, then the next part starts by itself.
- Voice: the computer's own offline speech, captions always shown. Recorded prompts may come later.
- Space stops everything during the session screens. On the sound screen only Esc and Stop do, so Space can still work the controls.
- Leave after a stop shows any finished pictures; with none it goes home.
- Not built yet, for later stages: the small camera view on the position screen (the interface gets no video), body scan, demo without camera, learn cards, save picture, speech marks.

### 22 Dec 2026: Stage 2 shape
- The SDK runs in an Electron utility process. The head pose is computed there, so raw face points never leave it.
  The key goes only into that process's environment, read from .env by main (secure storage comes later).
- Stop ends the utility process instead of waiting for the SDK's stop; the operating system frees the camera.
  Self-check: the process ended 16 ms after Stop reached it.
- Head poses are mirrored (moving to your right is positive), like a mirror.
- Body picture: one normal breath moves it 6 mm up and down and 1% taller, after taking away a 4 s running average.
  Starting values, to be tuned on recordings in stage 4.
- Vitest upgraded from 3 to 5.1.2: version 3 had known security advisories (npm audit) and blocked Vite 8.

### 22 Dec 2026: No yes-or-no breath-hold verdict; chest movement moves the picture (approved by the user)
- Four real runs showed the yes-or-no verdict is not reliable on this webcam (fresh runs: 2 of 7 kept, 2 to 8 false
  keeps in 111). The data does show holds usually move the chest less than normal breathing.
- So the body rehearsal never says "you held it" or "you failed". The real chest trace moves the SIMULATED picture
  line by line, as head movement does; the picture shows the result. This matches how breathing blurs real body scans.
- Spec section 10 (breathing steps 2 to 5) and stage 4's "early breath is marked" are replaced by this. The hold code
  stays for analysis only.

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
