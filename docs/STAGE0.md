# Stage 0: signal proof

Checks whether a webcam and Presage SmartSpectra (`@smartspectra/node-sdk` 3.5.0, telemetry off;
face points, chest breathing and breathing rate)
can see small head movements and breath-holds well enough for Keepstill. Spec sections 10 and 22.

No video is saved. Face points and the chest trace go to `recordings/`, which git ignores.
The Presage key is read from `.env` (also git-ignored) and is never printed.

## Set up (once)

1. Copy `.env.example` to `.env`, open `.env` in Notepad and paste your key after `SMARTSPECTRA_API_KEY=`.
2. `npm install`, then `npm run check` (types and tests).

## Runs

| Goal (spec 22) | Command | Runs |
| --- | --- | --- |
| First look at the signals | `npm run probe -- --test free --seconds 90` | 1 |
| Camera jitter | `npm run probe -- --test still` | 3 |
| Known movement | `npm run probe -- --test move --step 3` and `--step 5` | 1 each (10 trials) |
| Breath-holds | `npm run probe -- --test holds --count 7 --hold 8` (use 5 or 8 s) | 3 (7+7+6 = 20) |
| Early breaths | `npm run probe -- --test early --count 5` | 2 |
| Noise and screen | repeat a short `still` and `holds --count 3` with `--noise` and a dimmed screen | 1 each |
| Network | add `--net` to any one run | 1 |

Sit so your head, shoulders and chest are all in view: Presage stops face points when it cannot see your chest.
Add `--voice` to hear the instructions. Stop at any time with Space, Esc, Q or Ctrl+C.
Stop the breath-holds if you feel dizzy or unwell.

## Read the results

`npm run analyse -- recordings\*.jsonl` prints every file, then the go or no-go table.
Paste that output for review. It contains numbers only, no face points and no key.

## Proposed rules still to approve

- "Seen" for a known movement: the measured step is at least half the true step.
- "Told apart": one threshold sorts at least 90% of 3 mm and 5 mm trials correctly.
- An early breath is "marked" when detected between 0.5 s before and 3 s after "Breathe now".
- A hold is "not seen" when the trace has a gap over 300 ms, or the camera reports a problem
  (other than movement) for more than 20% of the hold.
