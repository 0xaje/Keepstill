# Progress

Deadline: **28 December 2026, 08:59 Lagos time.** Times below are Lagos dates.

Rule for this file: only results that were actually run go here, with the numbers. Anything not yet proven says
**Not proven yet**. SIMULATED results are labelled SIMULATED.

## Status by stage (SPEC section 24)

| Stage | State | Evidence |
| --- | --- | --- |
| 0. Signal proof | Live runs under way | Real runs on 22 Dec on the user's laptop webcam (below). `npm run check`: 73 of 73 tests pass (22 Dec). |
| 1. Picture engine | Built 22 Dec | SIMULATED engine check below. Not yet driven by live signals. |
| 2. Sensing | **Done, proven 22 Dec** | The user ran two live 45 s head pictures in the app: moving gave a clear double outline and rotated ghost hands; staying still gave a much sharper picture. `npm run check`: 88 of 88 tests pass. Stop timing in the notes below. |
| 3. Head rehearsal | Built and run live by the user 22 Dec; new-person test not proven yet | The user's screen recording (22 Dec, 9 min) shows the whole short head scan run start to finish: choose, safety, consent, position (steady in about 25 s), sound, 35 s settle, 3 parts with pauses, one camera wait in part 3 that paused and resumed, reveal, explore, and undo of all 9 movements in part 1, which repaired the picture. The recording's sound track shows the voice lines and all three part sounds playing, and quiet during the pauses. Second recording (22 Dec, 5 min): Space during part 1 showed Stopped with Rest, Continue and Leave; Continue went back to position and restarted part 1 without settling again. After the sound fix the three part sounds measured about -40, -42 and -42 dB (before: -40, -48, -52). The picture stayed in view while the movement list scrolled. The user confirmed they shifted their head on purpose in part 1 of both runs and kept still in parts 2 and 3; the app marked that shift as the movement that changed part 1 most (about 26 mm and 35 mm, approximate). Sound samples: the user reports they played (22 Dec); the button also works in a self-check. **Not proven yet: a new person finishing unaided.** No second person was available on 22 Dec. `npm run check`: 107 of 107 tests pass. |
| 4. Body rehearsal | Built and run live 4 times by the user 22 Dec; an early breath during a live hold is not proven yet | Body scan: short (1 picture) or standard (2), 4 holds each, hold after breathing out or in, 5, 8 or 10 s holds, 20 s rests, at most 8 holds. Lines are collected only during holds, from the real chest trace with its straight-line slide removed. A hold the camera could not follow is never counted as still: it is done again, or marked. No yes-or-no verdict (decision 22 Dec). `npm run check`: 115 of 115 tests pass. Self-check: the choose screen shows the body options, with no interface errors. First live run by the user, 22 Dec (short scan, hold after breathing out, 8 s): it reached the results. Explore marked chest movement in hold 1 (about 3 s in) and hold 2 (about 2 s in), nothing in holds 3 and 4, and undo of both worked. The recording shows only the results screen, so the holds themselves are not checked. Second live run, 22 Dec, recorded from the start: the commands, 8 s countdown, release and 20 s rests all ran on time, 4 holds, none redone. Marks in hold 1 (about 5 and 6 s in) and hold 3 (2, 4, 6, 8 s in), none in hold 2. In the recording, the on-screen chest line shows a sharp change about 4 s into hold 3 and a bump right after "Now hold" in hold 2 (inside the 1.5 s that is ignored), so the marks follow Presage's chest line. The person could not recall which hold they breathed in, so whether the marks match the body is not proven yet. The picture damage was clearly visible this time. Third live run, 22 Dec, with the numbers-only test switch: the person followed the commands and held still in all 4 holds (their account; the planned deliberate breath in hold 2 was not done). The app still marked 7 movements in all 4 holds, mostly "about 2 seconds in". Saved numbers: chest trace 30 per second; after removing the slide, the hold windows reached 0.46, 0.32, 0.70 and 0.23 of a normal breath, against the 0.30 mark limit. The causes: the chest is still settling 1.5 to 3 s after "Now hold" (trace time), and in hold 3 the release breath shows in the trace about 0.4 s before the window ends. With the window starting 2.5 s after "Now hold" and ending 0.5 s earlier, the same holds read 0.21, 0.28, 0.27 and 0.10, while the release breaths read 1.05, 2.81 and 2.06. **The body marks were not reliable with the spec's 1.5 s and 30% values.** Fix approved and built (DECISIONS, 22 Dec): window 2.5 s after "Now hold" to 0.5 s early, mark above 45%, one mark per hold. Replaying the same saved run through the real code: 22%, 28%, 27% and 11%, **no marks**. `npm run check`: 118 of 118 tests pass. Fourth live run, 22 Dec, with the fix (plan: one big breath at "4" in hold 2): holds read 24%, 34%, 24% and 68% of a normal breath; one mark, "hold 4, about 4 seconds in". The saved chest trace in hold 2 is the flattest of the four (one-second ranges 0.09 to 0.19 against a normal breath of 0.54), while the breaths after each hold show clearly (ranges about 1). The person followed the app's commands in every hold (the app never asks for an early breath; that was only a test instruction), so runs 3 and 4 are both held-still runs. **Result with the fix, 8 still holds: 7 with no mark, 1 marked (hold 4 of run 4, 68%).** Real-breath check from the same records: the breath the app asks for after each hold ("Breathe normally"), read through the same code with the window moved to end 2 s after it (`npm run replay-body <file> --release`): **6 of 6 breaths marked** (54%, 135%, 171%, 82%, 170%, 115%); the last hold of each run is not counted because the camera stopped. So still holds read 11% to 68% and breaths 54% to 171%: they overlap a little, as stage 0 found. Not proven yet: an early breath during a live hold. |
| 5. Results | Built 22 Dec; numbers match a hand check on a live run (22 Dec) | Reveal, Explore, Compare existed from stage 3. Added for spec section 14: the timeline's triangles can be pressed to undo a moment (same as the list), a breathing line and talking marks on head timelines, a legend, and a table view (spec section 19). Presage TALKING is requested; if the SDK refuses it, sensing starts without it (not tested live yet). Moments now follow the spec in real time: grouped within 1 second and kept only when 150 ms or longer (before, a fixed 6 lines, which is 1 second only for 45 s parts). Body marks now count lines above the limit from the hold's own baseline, at most one per hold. Hand check: `python -I scripts/hand_check.py <record>` recomputes the shown numbers separately from the app code. Tested on records made with the app's code (the user's saved body run and a SIMULATED head case): all numbers match; with two numbers changed on purpose it reported both. `npm run check`: 122 of 122 tests pass. First live run, 22 Dec (taster head scan, a deliberate head turn and counting aloud): **Presage TALKING works on this webcam** (accepted at start; 1382 talking samples, 130 marked as talking). The screen recording shows the new timeline drawn with movement triangles, the breathing line, talking dots, waiting hatching and the legend, and the words "Talking at 0:18, about 13 seconds". The results numbers were not saved (the record closed when the camera stopped, before the results were written); fixed, the record now stays open until the app closes. Second live run, 22 Dec (taster head scan with one head turn), numbers saved: **the hand check found 8 wrong numbers** in what the screen showed. Causes: (1) the app counted the head as settled while it was still moving (settled meant 3 lines within the full limit), so a swing was cut to one line; (2) slow drift became many one-line moments, sized from the line before ("less than 1 mm") while found from the settled place. Fixed: settled now means half a second within half the limits; size is measured from where the person was settled; trimming uses the same place; slow drift (never past the limit within one second) is worded "Slow drift, about 2 mm". The same saved poses, re-marked with the fixed rule: 9 moments, **all numbers match the hand check** (17 lines past the limit, all inside moments). With two numbers changed on purpose the check reports both. Tests for both bugs added; `npm run check`: 124 of 124 pass. Third live run, 22 Dec, with the fixed app (taster head scan, one head turn): the results the screen showed were saved and **all numbers match the hand check** (44 checks, 10 moments, 24 lines past the limit, all inside moments; the head turn at 0:13, about 38 mm, stayed). Re-marking the saved poses with the code gives the same 10 moments. TALKING accepted again. **Stage 5 done criterion met: numbers match a hand check.** Not proven yet: that the talking times match when the person talked (the timeline shows talking, but nobody timed it by hand). Not built, by decision: "3 of 4 holds kept" (no yes-or-no hold verdict, decision 22 Dec). |
| 6. Care and privacy | Built 22 to 23 Dec; Finish here after 20 s away not proven live (credits ran out) | **Settings screen with the Presage key in secure storage (user's choice, 22 Dec).** The person copies the key and presses Save key from clipboard; main reads it from the clipboard, encrypts it with Windows secure storage (Electron safeStorage) and clears the clipboard. The key never enters the interface. A `.env` key still works as a fallback for developers. Also Remove saved key (with a confirm) and Reset sound settings. No-key and key-refused problems now offer Open Settings. Self-check run 22 Dec (own test folder): junk clipboard refused with a clear message; a key-shaped test value saved, clipboard emptied, decrypted back to the same value, then removed; no interface errors; Settings screenshot checked. `npm run check`: 127 of 127. Not proven yet: saving the real Presage key this way and running a scan with it. Also built 22 Dec, section 17: **computer sleeps or is locked**: main ends sensing (camera off) and the screen says the session ended safely, finished parts kept; **sensing crashes**: sound off, finished parts kept, buttons Start the camera again and See the finished parts; **person leaves, body scan**: no new breath command while the chest cannot be seen, the rest clock waits, after 20 s Finish here (head scans already did this); **movement that cannot be controlled**: there is no warning tone anywhere; when a quarter of lines are in movements or ten or more a minute, Explore offers Try with the sound off and Choose a shorter rehearsal, with words that do not blame (tested); **network**: `scripts/network-check.ps1` lists the addresses Keepstill connects to during a run. Screens self-check: no interface errors. `npm run check`: 131 of 131. Live run 22 Dec: the user saved the real Presage key in Settings (an encrypted key file now exists; its contents were not read) and finished a taster head scan with it. Network check during that run (7 min, once a second): Keepstill connected to **one internet address only, 15.197.69.23 port 443** (encrypted), seen for 28 s; reverse name an AWS Global Accelerator host. It does not match the addresses of the Presage hostnames found inside the SDK (vandv, smartspectra, physiology and presagetech.com), so which Presage service it is, is not proven yet. Live tests 22 Dec (user's screen recording and screenshot): **lock during a body scan: passed**, the screen said the session ended safely and the camera is off, with Start the camera again and Leave. **Leaving during a body scan: partly passed**: during the rest the scan said "I can't see you. The scan will wait.", froze the rest clock at 16 s, then said "Seeing you again" and carried on. It waited only about 9 s, so Finish here (after 20 s) was not reached. The saved record (the test switch was still on) shows face points and chest both stopped for 9 s (879 to 888 s) and came back together with good camera quality, so the person really was back; the flat line after it was not an empty chair (my first guess from the video was wrong). Kept anyway as a safety rule: body scans also wait when the face points stop, and a hold during which the person was not seen is done again. The session's two head results: **all numbers match the hand check**. **Movement offer**: a taster head scan had 2 movements, so the offer correctly did not appear. **Found**: that scan's timeline said "Talking at 0:00, about 45 seconds" with the test switch off, so the cause cannot be checked; earlier saved runs had talking marked 10 to 21% of the time. The user confirmed they were silent, so the 45 s of talking was false. Cause: Presage reports short bursts of talking while people are silent, and the app stretched each sample to 1.5 s and joined them. Fixed: a line counts only while Presage's latest sample says talking (within 0.3 s), and only unbroken runs of 1.5 s or more are shown, worded "Possible talking" with "a hint only: Presage can miss it or mark it wrongly". **But in the user's silent taster run (saved record, 22 Dec) Presage reported talking in long unbroken runs, up to 8 s, through most of the scan; the stricter rule would still show 16 spans.** So no threshold can make it honest on this webcam. **Decision 23 Dec: talking is no longer shown in the results** (still saved by the test switch). Replayed on the 3 earlier saved runs: counting aloud run, shown at 71 s for 8 s and 79 s for 2 s; head-turn run, 2.5 s and 1.6 s (whether the user spoke is not known); silent run, none. Tests added; 134 of 134 pass. Not proven yet: Finish here after 20 s away, the fixed face check live, the movement offer on screen, talking on a fresh silent run. |
| 7. Polish | **Built 23 Dec; full keyboard run passes** | **No-camera demo** (SIMULATED, labelled on every screen; Home, Consent and problem screens offer it): 30 s head scan through the real engine, results and undo; test: exactly 3 made-up movements. **Learn cards** (the spec's five, word for word; radiographer review still needed). **Settings**: larger text, extra time (pauses x2, rests x1.5), scanner sound, spoken instructions, keep my pictures (off by default), Delete everything with confirm. **Save picture** (PNG with "practice picture, SIMULATED, not a medical image" burned in; the person picks where). **Saved pictures** (contact sheet, only when turned on). Reduced motion follows Windows. **Keyboard-only run** (`KEEPSTILL_SMOKE=keyboard`, real key presses, only Tab, Enter, Space, Esc): Settings toggles, all 5 learn cards, demo start to finish, Explore, Undo, table, saved pictures, Esc stop, Delete everything: **37 of 37 steps pass, no interface errors** (23 Dec); screenshots checked. Found by the demo test and fixed in the real rule: a sudden shift that stays, done within one line, was dropped as too short; live runs re-checked, unchanged and matching the hand check. Not proven yet: a real screen reader (NVDA or Narrator) run; Source Sans 3 is not bundled (system font used; bundling needs a font download). |
| Live check, 23 Dec (new key) | Done | The user saved the new key in Settings; Presage ran with no errors. Four taster head scans with the test switch: **all numbers on screen match the hand check, in all four.** Three fresh scans in a row (decided before seeing them): 5, 6 and 8 moments, biggest about 2 mm, 2, 2 and 7 of 256 lines past the limit. **No improvement across the three; not claimed.** The limits differ per scan (0.85, 2.00, 0.80 mm, set from the camera at the start), so counts are not a fair comparison. Movement offer: shown on screen for the 8-moment scan (screenshot), which found the rule fault fixed in DECISIONS (23 Dec). Walking away during a body scan, first try: **failed** (Presage repeated frozen face points with a fine code; the scan carried on with nobody there). Fixed (DECISIONS, repeated face points). Second try with the fix, screen recorded: **passed**. In the rest after hold 1 the screen said "Waiting for you", "I can't see you. The scan will wait.", the rest clock stayed at 18 s, **Finish here appeared** after about 20 s away; on return it said "Seeing you again" and the clock ran on (14, 10, 6 s). Presage sent no face points at all for the 27 s away this time. Found: while the screen recorder ran, Presage delivered about 16 face frames a second instead of 30. |
| 8. Release | Docs written 23 Dec; video, testers and post not done | README (install, key, demo, privacy, limits, credits), docs/PRIVACY.md, a video plan and a draft post (both kept on this computer only, not in the repository). Screen recordings kept in `video-clips/` (git-ignored). Code pushed to the public repository https://github.com/0xaje/Keepstill on 23 Dec, with the user's approval. Windows download built 23 Dec (`npm run package-win`, dist/Keepstill-win32-x64.zip, 198 MB): unzipped copy passed the keyboard run (37 of 37, no errors) and the screens check, and the Presage SDK loads its Windows files from the package. Not proven yet: a live camera scan from the download (needs the new key); not yet uploaded to GitHub Releases. 23 Dec, night: README rewritten for judges (signals table, screenshots, evidence, architecture), docs/EVIDENCE.md added, GitHub check workflow added; docs/SPEC.md removed from the public repository and its history (it held a video plan and another project's name), kept on this computer. Not done: **Presage credits ran out 22 Dec**; the user has a new key for the live video on 24 Dec. Still to do: the live recording and edit, testers, someone else installing from the README, the post. |

## Stage 0 go or no-go (real runs only)

| Test | Goal | Result |
| --- | --- | --- |
| Camera jitter | Under about 1 mm, 95% of the time, 3 runs | **GO, proven**: 0.45, 0.33, 0.23 mm |
| Known movement | 3 mm and 5 mm seen and told apart | **Not proven yet.** 3 tries failed because of the method (below) |
| Breath-holds | At least 18 of 20 | **NO-GO on this webcam.** Fresh runs 3 and 4: 2 of 7 kept each, 8 and 2 false keeps in 111 |
| False keeps (our safety check) | None | **Failed.** Run 1: 0 of 111. Run 2: 1 of 87. Run 3: 8 of 111. Run 4: 2 of 111 |
| Early breaths | At least 9 of 10 | Not run |
| Noise and dim screen | No clear loss | Not run |
| Network | Know what is sent | Not run |

## Facts measured on the user's webcam (22 Dec)

- Face points: 478 per frame (iris included), 26 to 30 frames a second, whole pixels. Iris about 12 px wide, so about
  1 mm per pixel at the user's distance.
- Face points stopped while Presage reported "chest not visible" (0 frames in 13.8 s). They kept coming during
  "excessive motion" (62 frames in 2.1 s).
- Chest trace about 30 samples a second.
- Presage sent only the fields requested.
- Stop, every run: sound off in under 1 ms; the SDK's own stop took 584 to 710 ms and closing took 0.6 to 3.0 s.
  So the 100 ms Stop rule **cannot** rely on the SDK's stop. Not yet solved.
- Presage warned that this camera driver has no exposure lock.
- The SDK's sample times run about 0.2 to 0.3 s ahead of the laptop clock, so end-to-end delay is not measurable this way.

## Stop timing in the app (real, 22 Dec)

| How Stop ends the camera process | Measured from | Times |
| --- | --- | --- |
| Polite kill | the user's click | 100 ms, 82 ms (one at the limit) |
| Hard kill (current) | Stop reaching main, with live face data flowing | 92, 83, 67 ms |

The picture stops at once on the click. The camera process ends in 67 to 92 ms with the hard kill: inside the
100 ms rule, with a thin margin. Click to main added about 1 ms in the user's runs.

## Camera jitter: 3 still runs of 60 s

| Run | Jitter, 95% of the time | Still limit (3 x jitter) | Slow head drift |
| --- | --- | --- | --- |
| 1 | 0.45 mm | 0.84 mm | up to 6.3 mm |
| 2 | 0.33 mm | 0.60 mm | up to 4.8 mm |
| 3 | 0.23 mm | 0.48 mm | up to 5.0 mm |

Jitter is measured apart from the head's own slow drift (DECISIONS, 22 Dec).

## Known movement: not proven yet

- Method used: head still, laptop pushed between two books by hand.
- Try 1 measured (mm): 3.35, 13.73, 10.47, 1.92, 2.38, 5.14, 0.96, 3.01, 4.22, 7.49 for a 3 mm push, in mixed
  directions; the resting head position moved about 15 mm between trials. Try 2: no face seen. Try 3: stopped after 2 trials.
- These numbers measure the method, not the camera. Still to do: the spec's method (slide a printed face 3 mm and 5 mm),
  or a helper pushes the laptop while the person sits still.

## Breath-holds

| Run | Holds | Chest marked reliable | Rule | Kept | Breath | Not seen | False keeps |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 7 x 5 s | 76% | Spec rule | 0 | 7 | 0 | – |
| 1 | 7 x 5 s | 76% | Current rule | 5 | 1 | 1 | 0 of 111 |
| 2 | 7 x 8 s | 22% | Rule before the reliable check | 2 | 4 | 1 | 9 of 87 |
| 2 | 7 x 8 s | 22% | Current rule | 1 | 0 | 6 | 1 of 87 |
| 3 (fresh) | 7 x 5 s | 51% | Current rule | 2 | 1 | 4 | **8 of 111** |
| 4 (fresh, daylight, sat further back) | 7 x 5 s | 86% | Current rule | 2 | 2 | 3 | **2 of 111** |

- The user confirmed every hold in run 2 was held for the full 8 s.
- Current rule (DECISIONS, 22 Dec): read the trace 1 s late, remove the straight-line slide, and judge only when
  Presage marks at least 80% of the judged trace reliable. "Not seen" counts against the 18-of-20 goal.
- The current rule was shaped on runs 1 and 2. On fresh run 3 it **failed**: 2 of 7 kept and 8 false keeps in 111.
- Run 4 was a fair re-test with no rule change, in daylight: Presage was more confident (86% reliable), but the
  result was the same, 2 of 7 kept with 2 false keeps.
- A yes-or-no "you held your breath" verdict from the chest trace is **not reliable** on this webcam (4 runs).
- Belly trace: requested in runs 3 and 4, **never sent** by Presage, even sitting further back.
- Chest movement amount (travel per second of the smoothed trace, as a share of a normal breath), measured on all 4
  runs: holds were below the median of normal breathing in 6, 5, 5 and 5 of 7 holds; breathing medians 0.75, 0.56,
  0.63, 0.62. So holds usually move the chest less, but the two overlap. A continuous amount is supported by the
  data; a yes-or-no verdict is not.
- Presage SDK 3.5.0 offers a second trace, ABDOMEN_BREATHING (belly). It was requested in run 3, but **Presage sent no
  belly samples** (fields received: rate, chest trace, face points only). APNEA and BREATHING_AMPLITUDE are marked unavailable in the SDK and make start() fail.

## Stage 1 engine check (SIMULATED movement, 22 Dec)

Difference from the still picture, seed pod / pocket watch / spiral shell:

| Movement | Difference | After undo |
| --- | --- | --- |
| 3 mm slip that stays | 32% / 36% / 33% | 0% |
| 2-degree tilt that stays | 12% / 31% / 12% | 0% |
| 4 mm twitch mid-scan | 24% / 24% / 20% | 0% |
| Same twitch at the start | 2% / 2% / 2% | 0% |
| Breathing throughout | 28% / 30% / 29% | 12% / 14% / 12% (breathing below the still limit is not a "moment") |

Speed on this PC: a full rebuild for undo takes 9 to 20 ms; a new tilt or breathing step about 25 to 50 ms.

## Next

1. Breath-hold run 3: 7 x 5 s with the chest and belly traces (fresh data for the current rule).
2. Known movement with the spec's method or a helper.
3. Early breaths, noise and dim screen, network.
4. Stage 2: sensing process and a live picture, including a Stop that does not wait for the SDK.

## Open questions

- Pass rules for "seen", "told apart" and "marked" are proposals awaiting the user's approval (`docs/STAGE0.md`).
- Stop within 100 ms: not solved (see facts above).
- "Face not forward" wording ("Face the camera.") awaits approval.
- `docs/SPEC.md` (the full spec) is kept on this computer only, not in the public repository.
- The user to confirm eligibility (18+, DEV member) and that the challenge page shows it as open.
