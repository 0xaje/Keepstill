# What we measured

Every number here comes from a real run on one Windows laptop webcam, by one adult, 22 to 23 December 2026, unless it
says SIMULATED. Full notes: [PROGRESS.md](PROGRESS.md). Decisions that followed: [DECISIONS.md](DECISIONS.md).

## The SDK was tested before the app was built on it

| Question | What we found | What Keepstill does about it |
| --- | --- | --- |
| Can face points see small head movement? | Camera jitter 0.45, 0.33 and 0.23 mm (95% of the time) in three 60 s still runs. 478 points a frame, 26 to 30 frames a second | The still limit is set above the jitter |
| Does the chest trace arrive on time? | About 30 samples a second, about 1 s late | Breath-holds are judged with that delay built in |
| Can it say yes or no to "you held your breath"? | **No, not reliably** on this webcam: 4 runs, at best 2 of 7 holds kept, with false keeps | Body scans show how much the chest moved in each hold, never a pass or fail |
| Can it see the belly? | ABDOMEN_BREATHING was requested and **never sent** | Not used |
| Is the talking signal trustworthy? | **No**: it marked talking through most of a silent run, in unbroken runs up to 8 s | Talking is not shown |
| What happens when the chest leaves the view? | Face points stop too (0 frames in 13.8 s) | Head scans also frame the chest; the scan waits instead of guessing |
| What if the person walks away? | Presage kept sending face points for 35 s with a "fine" camera code, but **exactly the same position every frame** (1,040 frames). A real still face never repeated for more than 5 frames | 15 identical frames in a row (half a second) count as "not seen": the scan waits |
| How fast does the SDK stop? | Its own stop took 584 to 710 ms | Stop ends the sensing process itself: **67, 83 and 92 ms** after Stop reached the main process in three earlier runs |

## The numbers on screen were checked by hand

`scripts/hand_check.py` recomputes every number the results screen showed, from numbers saved during the run, with
code written separately from the app.

- Second live head run: the check found **8 wrong numbers**. Cause: the app counted the head as settled while it was
  still moving, and sized slow drift from the line before. Fixed, with tests for both.
- Third live head run, with the fix: **all 44 checks match** (10 moments, 24 lines past the limit, all inside moments).
- A later session's two head results: **all numbers match**.
- Body scan marks: the first rule marked movement in still holds. After the fix (judge from 2.5 s after "Now hold" to
  0.5 s before the end, mark above 45% of a normal breath): **7 of 8 still holds unmarked, 6 of 6 real breaths marked**.
  Still holds and breaths still overlap a little (11% to 68% against 54% to 171%), so the wording stays "about".

## Undo really repairs the picture (SIMULATED engine check)

![Top row: the picture with a movement. Bottom row: the same scan after Undo](images/undo-check-seed-pod.png)

Columns: still, a 3 mm slip that stays, a 2-degree tilt, a 4 mm twitch mid-scan, the same twitch at the start,
breathing throughout. Difference from the still picture before and after Undo:

| Movement | Before Undo | After Undo |
| --- | --- | --- |
| 3 mm slip that stays | 32% | 0% |
| 2-degree tilt that stays | 12% | 0% |
| 4 mm twitch mid-scan | 24% | 0% |
| Same twitch at the start | 2% | 0% |
| Breathing throughout | 28% | 12% (breathing below the still limit is not a "moment") |

A full rebuild for Undo takes 9 to 20 ms on this PC.

## Privacy, measured

- Network, 7 minutes during a live scan, sampled once a second: **one internet address only** (port 443, encrypted).
  Which Presage service it is, is not proven.
- No video is saved anywhere. The interface never receives video or face points, only head position numbers.

## Using it

- Keyboard only (real key presses: Tab, Enter, Space, Esc), from Settings through the demo, Undo, the table and Delete
  everything: **42 of 42 steps pass, no interface errors**.
- Lock the computer during a scan: sensing ends, the camera turns off, and the screen says so. Passed.
- Leave during a body scan: the scan says "I can't see you. The scan will wait." and the rest clock waits. Passed.

## Not proven yet

- A second person finishing a rehearsal without help.
- A real screen reader run (NVDA or Narrator).
- A known 3 mm and 5 mm movement told apart (the method we used measured the method, not the camera).
- An early breath during a live hold, marked on purpose.
- Any other webcam, room, skin tone or face.
