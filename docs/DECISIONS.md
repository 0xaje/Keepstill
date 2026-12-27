# Decisions

Newest last. Each entry: what, why, and who decided.

### Release review

Demo retries remain simulated. Opening the live signal test requires the same disclosure as a rehearsal.
A return Home clears consent and attempts. Compare keeps only matching rehearsals.
Stop cancels a pending start and silences the guide. A queued restart waits for process exit.

Earlier notes cover [rehearsals and results](REHEARSAL-DECISIONS.md) and [signal processing](SIGNAL-DECISIONS.md).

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

### 27 December 2026 · Submission review

- Count hold prompts when they start. Stop or a missed reading must not allow a ninth prompt.
  If the signal is lost on the last hold, keep only complete pictures. Do not infer stillness from a missing trace.
- Stop the sensing process in Electron on SDK errors or a lost interface. The live test discards old
  breath calibration on Stop and ignores late readings until the next start.
- Manual PNG exports follow the current Undo view. Automatic saving keeps the original picture.
  The PNG identifies simulated data and the number of removed movements.
- Include renderer dependency notices in the Windows archive, alongside the existing SDK notices.
