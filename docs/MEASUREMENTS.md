# Earlier development measurements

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
  So the 100 ms Stop rule **cannot** rely on the SDK's stop. See the later camera process timings below.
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
