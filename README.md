# Keepstill

**Practise an MRI scan at home, and undo the moment you moved.**

Keepstill is a Windows desktop app. It rehearses an MRI scan with your normal webcam. Presage SmartSpectra reads
your real head movement and your breathing, and that movement changes a SIMULATED practice picture line by line,
the way movement blurs a real scan. When the picture is finished you can press **Undo this moment** on any movement
and watch the same scan rebuild without it.

> Keepstill is practice, not medical advice. It cannot tell whether an MRI is safe for you, and it does not predict
> how your scan will go. For adults (18+) only. Your clinic's instructions always come first.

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

## Download for Windows (easiest)

1. Download **Keepstill-win32-x64.zip** from the [Releases page](https://github.com/0xaje/Keepstill/releases).
2. Unzip it anywhere and double-click **Keepstill.exe**. It is not signed, so Windows may say it is from an unknown
   publisher: choose **More info**, then **Run anyway**.
3. No camera or key? Choose **Try without a camera** for a SIMULATED demo.

You need Windows 10 or 11 (x64). Live practice needs a webcam and your own Presage SmartSpectra API key
([get one here](https://physiology.presagetech.com/auth/register)).

## Build from source (Windows)

You need [Node.js 24](https://nodejs.org/).

```powershell
git clone https://github.com/0xaje/Keepstill.git
cd Keepstill
npm install
npm run app
```

`npm run app` builds Keepstill and opens it. `npm run package-win` makes the Windows download in `dist/`.

**Add your Presage key:** open **Settings**, copy your key, press **Save key from clipboard**. Keepstill reads it
from the clipboard, saves it encrypted with Windows' own secure storage (only your Windows account can read it) and
clears the clipboard. The key is never shown on screen and never reaches the app's interface. (Developers can
instead put `SMARTSPECTRA_API_KEY=...` in a `.env` file in this folder; see `.env.example`. A saved key wins.)

**Try it without a camera:** on the home screen choose **Try without a camera**.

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

## Built with

- [Presage SmartSpectra](https://github.com/Presage-Security/SmartSpectra) Node SDK 3.5.0: face landmarks, chest
  breathing trace, camera quality codes.
- [Electron](https://www.electronjs.org/), [React](https://react.dev/), [Vite](https://vite.dev/),
  [fft.js](https://github.com/indutny/fft.js) (MIT) for the picture engine's Fourier transforms, TypeScript, Vitest.
- Built with help from Claude Code (AI), disclosed in the post.
