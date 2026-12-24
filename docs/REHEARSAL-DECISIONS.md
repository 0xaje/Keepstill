# Rehearsal decisions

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
