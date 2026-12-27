# Development and architecture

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
- `src/sensing`: the only code that talks to the SDK. It runs as its own process, so Stop can request termination independently.
- The key is read in the main process and passed only to the sensing process. The interface never sees it.

## Built with

- [Presage SmartSpectra](https://github.com/Presage-Security/SmartSpectra) Node SDK 3.5.0: face landmarks, chest
  breathing trace, breathing rate and camera quality codes.
- [Electron](https://www.electronjs.org/), [React](https://react.dev/), [Vite](https://vite.dev/),
  [fft.js](https://github.com/indutny/fft.js) (MIT) for the picture engine's Fourier transforms, TypeScript, Vitest.
- The [One Euro filter](../src/core/movement/oneEuro.ts) follows Casiez, Roussel and Vogel (CHI 2012).
- React DOM uses Scheduler. The Windows build includes the renderer notices in RENDERER-LICENSES.txt
  and the SDK notices in PRESAGE-SDK-THIRD-PARTY-NOTICES.txt.
- Development assistance from Claude Code and OpenAI Codex.
