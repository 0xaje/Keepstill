# Keepstill

[![Checks](https://github.com/0xaje/Keepstill/actions/workflows/check.yml/badge.svg)](https://github.com/0xaje/Keepstill/actions/workflows/check.yml)

**Practise an MRI scan at home, see what one movement does to the picture, then undo it.**

An MRI scan asks you to lie still for a long time, and movement can blur the picture. Most people meet that for the
first time inside the scanner. Keepstill lets an adult practise first, at a desk, with an ordinary webcam.

Presage SmartSpectra reads your real head movement and breathing. That movement changes a SIMULATED practice picture
line by line, the way movement affects a real scan. When the picture is finished, press **Undo this moment** on any
movement and watch the same scan rebuild without it. Others can tell you that you moved. Keepstill shows you what the
movement did.

![The finished practice picture (SIMULATED demo)](docs/images/demo-result.png)

> Keepstill is practice, not medical advice. It cannot tell whether an MRI is safe for you, and it does not predict
> how your scan will go. For adults (18+) only. Your clinic's instructions always come first.

## How it responds to human signals

| Live signal from Presage SmartSpectra | What changes on screen |
| --- | --- |
| Face landmarks (478 points, about 30 a second), turned into head position and tilt | Each new picture line is built with your head where it really was. A shift or tilt blurs or doubles the lines drawn at that moment |
| Chest breathing trace (about 30 samples a second) | In the body scan, chest movement during each "Now hold" builds the picture. A breath during a hold shows in it |
| Camera quality codes (face not found, chest not visible, too much motion) | The scan pauses and says "I can't see you. The scan will wait." It never guesses |
| Your movement over the whole scan | Results: a timeline of every moment, its size in plain words, **Undo this moment**, and Compare for two attempts |

Video stays inside the Presage process on your computer and is never saved. The interface receives only head position
numbers and the chest trace. Stop (button, Space or Esc) ends sound, scan and camera in under 100 ms (measured: 67 to
92 ms).

![Undo check, SIMULATED: top row with a movement, bottom row after Undo](docs/images/undo-check-seed-pod.png)

*Engine check (SIMULATED movement): top row, the picture with a slip, a tilt, a twitch or breathing; bottom row, the
same scan after Undo. What we measured with the live SDK is in [docs/EVIDENCE.md](docs/EVIDENCE.md).*

## What it does

- **Head scan:** keep your head still while a hidden picture builds (Taster, short, standard or long).
- **Body scan:** breathe in, breathe out and hold when asked. Your chest movement during each hold builds the picture.
- **Real signals:** Presage face points give head position and tilt; the Presage chest trace gives breathing.
  Camera quality codes pause the scan ("I can't see you. The scan will wait.") instead of guessing.
- **Results:** the finished picture, a timeline of what happened, a table view, **Undo this moment**, and Compare
  for two attempts.
- **Stop** (button, Space or Esc) ends sound, scan and camera at once (camera process ended in 67 to 92 ms, measured).
- **No-camera demo:** a labelled SIMULATED session that needs no camera, no key and no credits.
- **Care:** safety words before the first scan, consent before the camera, sound preview, captions for every spoken
  word, larger text, extra time, keyboard and screen reader use, Delete everything.

## Install and run (Windows)

You need Windows 10 or 11, [Node.js 24](https://nodejs.org/), a webcam, and your own Presage SmartSpectra API key
([get one here](https://physiology.presagetech.com/auth/register)). The demo needs no camera and no key.

```powershell
git clone https://github.com/0xaje/Keepstill.git
cd Keepstill
npm install
npm run app
```

`npm run app` builds Keepstill and opens it. (Optional: `npm run package-win` makes a Windows zip in `dist/` that runs
without Node.js.)

**Add your Presage key:** open **Settings**, copy your key, press **Save key from clipboard**. Keepstill reads it
from the clipboard, saves it encrypted with Windows' own secure storage (only your Windows account can read it) and
clears the clipboard. The key is never shown on screen and never reaches the app's interface. (Developers can
instead put `SMARTSPECTRA_API_KEY=...` in a `.env` file in this folder; see `.env.example`. A saved key wins.)

**Try it without a camera:** on the home screen choose **Try without a camera**.

## Evidence

We tested the SDK before building on it, and checked the app's numbers by hand. Short version (details in
[docs/EVIDENCE.md](docs/EVIDENCE.md)):

- Camera jitter of face points: 0.23 to 0.45 mm in three still runs, so small head movement is visible.
- A yes-or-no breath-hold verdict was **not reliable** on our webcam, so Keepstill shows how much the chest moved instead.
- Presage's talking signal marked talking during a silent run, so Keepstill does not show talking.
- A hand check found 8 wrong numbers in an early live run; after the fix, all 44 checks on the next live run matched.
- Keyboard only: 37 of 37 steps pass.

## Checks

```powershell
npm run check
```

Type check and all unit tests (the picture engine, undo, movement marking, breath-holds, waiting, wording, demo).
Full keyboard-only run (real key presses, no mouse, uses the demo so no camera is needed):

```powershell
npm run build
$env:KEEPSTILL_SMOKE='keyboard'; npx electron .; Remove-Item Env:KEEPSTILL_SMOKE
```

`scripts/hand_check.py` re-checks a live run's results by hand, from numbers saved with the test switch
(`scripts/record-body.ps1`, numbers only, never video).

## Privacy

| Data | Where it is | How long |
| --- | --- | --- |
| Video | Memory only | Moments. Never saved |
| Face points and chest trace | Memory only | Until the results close |
| Movement for each picture line | Memory only | Until the results close |
| Saved pictures | This computer | Only if you turn on "Keep my pictures"; until deleted |
| Settings | This computer | Until reset or Delete everything |
| Presage key | Windows secure storage | Until you remove it in Settings |

- Presage software does the sensing on your computer. It contacts Presage to check your key and count usage.
  Optional SDK telemetry is turned off. In a measured 7-minute session the app connected to one internet address
  only (port 443, encrypted). See [docs/PRIVACY.md](docs/PRIVACY.md).
- No accounts, analytics, advertising or AI service. Keepstill requests no heart metrics.

## Limits (measured, honest)

- A yes-or-no "you held your breath" verdict from the chest trace was **not reliable** on our webcam, so body scans
  show how much the chest moved during each hold instead of a pass or fail.
- Presage's talking signal marked talking while the person was silent, so Keepstill does not show talking.
- Each person needs their own Presage key, and Presage credits are used while the camera reading runs.
- Tested on one laptop webcam by one person so far. See [docs/PROGRESS.md](docs/PROGRESS.md).

## How it is built

```mermaid
flowchart LR
  cam[Webcam] --> sdk["Sensing process<br/>Presage SmartSpectra SDK<br/>(Electron utility process)"]
  sdk -- "head position, tilt,<br/>chest trace, quality" --> main[Main process]
  key[(Windows secure storage<br/>Presage key)] --> main
  main -- "numbers only, no video" --> ui["Interface (React)"]
  ui --> worker["Picture worker<br/>line-by-line engine, Undo"]
```

- `src/core`: the picture engine, Undo, movement marking, breath-holds and wording. Pure TypeScript with no Electron,
  React or Presage imports, covered by the unit tests.
- `src/sensing`: the only code that talks to the SDK. It runs as its own process, so Stop can end it at once.
- The key is read in the main process and passed only to the sensing process. The interface never sees it.

## Built with

- [Presage SmartSpectra](https://github.com/Presage-Security/SmartSpectra) Node SDK 3.5.0: face landmarks, chest
  breathing trace, camera quality codes.
- [Electron](https://www.electronjs.org/), [React](https://react.dev/), [Vite](https://vite.dev/),
  [fft.js](https://github.com/indutny/fft.js) (MIT) for the picture engine's Fourier transforms, TypeScript, Vitest.
- Built with help from Claude Code (AI), disclosed in the post.
