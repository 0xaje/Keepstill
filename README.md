# Keepstill

[![Checks](https://github.com/0xaje/Keepstill/actions/workflows/check.yml/badge.svg)](https://github.com/0xaje/Keepstill/actions/workflows/check.yml)

**Practise an MRI scan at home, see what one movement does to the picture, then undo it.**

[Watch the 1:55 demo](https://youtu.be/fsFH2bv4f2M) · [Read the DEV submission](https://dev.to/0xaje/keepstill-lets-you-practise-an-mri-scan-at-home-and-undo-a-head-turn-4okf)

An MRI scan asks you to lie still for a long time, and movement can blur the picture. Most people meet that for the
first time inside the scanner. Keepstill lets an adult practise first, at a desk, with an ordinary webcam.

Presage SmartSpectra reads your real head movement and breathing. That movement changes a SIMULATED practice picture
line by line in a simplified model. When the picture is finished, press **Undo this moment** on any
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
| Missing or stale signals and blocking camera quality codes | Head practice waits for fresh data. Body practice retries an unseen hold when there is room within eight prompts. Excessive motion alone is recorded as movement |
| Your movement over the whole scan | Results: a timeline of every moment, its size in plain words, **Undo this moment**, and Compare for two attempts |

Video stays inside the Presage process on your computer and is never saved. The interface receives derived head position, breathing data and status flags. Raw face points stay in the sensing process. In three earlier runs the sensing process exited 67, 83 and 92 ms after Stop reached the main process. Timing varies by system.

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
- **Stop** silences the guide, cancels pending camera starts and asks the system to end sensing.
- **No-camera demo:** a labelled SIMULATED session that needs no camera, no key and no credits.
- **Care:** safety words before the first scan, consent before the camera, sound preview, captions for every spoken
  word, larger text, extra time, keyboard and screen reader use, Delete everything.

## Install and run (Windows)

Use Windows 10 or 11, Git and [Node.js 24 (x64)](https://nodejs.org/). Live practice also requires a webcam and your own Presage SmartSpectra API key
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

**Try it without a camera** on the home screen to run the labelled demo. After the reveal, choose **Explore**.
Use **Undo this moment** and **Put it back** to compare the same picture. **Save picture** exports the displayed
version with a simulation label. Automatic picture saving is off by default and keeps the original results only.

**Try a live rehearsal** by choosing **Start a rehearsal**, **Head scan**, then **Taster**.
Choose **Watch the picture form**, review the safety and camera prompts and follow the positioning guide.
Press Escape to stop. To compare attempts, choose **Try again** after the first result and keep the same settings.
The scanner sound and spoken guide have separate controls. For silent practice, disable both in Settings.

## Evidence

We tested the SDK before building on it, and checked the app's numbers by hand. Short version (details in
[docs/EVIDENCE.md](docs/EVIDENCE.md)):

- Camera jitter of face points: 0.23 to 0.45 mm in three still runs, so small head movement is visible.
- A yes-or-no breath-hold verdict was **not reliable** on our webcam, so Keepstill shows how much the chest moved instead.
- Presage's talking signal marked talking during a silent run, so Keepstill does not show talking.
- A hand check found 8 wrong numbers in an early live run; after the fix, all 44 checks on the next live run matched.
- [Development checks and architecture](docs/DEVELOPMENT.md)

## Privacy and limitations

- Presage software does the sensing on your computer. It contacts Presage to check your key and count usage.
  Presage may receive measurements under its terms. Optional SDK telemetry is off. In a measured 7-minute session the app connected to one internet address
  only (port 443, encrypted). See [docs/PRIVACY.md](docs/PRIVACY.md).
- No Keepstill account, analytics, advertising or AI service. Keepstill requests no heart metrics.
- For live sessions each person needs their own Presage key, and Presage credits are used while the camera reading runs.
- Tested on one laptop webcam by one person so far. See [docs/PROGRESS.md](docs/PROGRESS.md).


See [data handling](docs/PRIVACY.md) and [architecture and credits](docs/DEVELOPMENT.md).
