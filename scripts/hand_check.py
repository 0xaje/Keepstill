# Hand check for stage 5 (spec section 24: "Numbers match a hand check").
# Reads a numbers-only record made with the test switch (scripts/record-body.ps1) and checks the
# numbers the results screen showed, using plain arithmetic written separately from the app code.
# Usage: python -I scripts/hand_check.py recordings/body-<time>.jsonl
import json
import math
import sys
from pathlib import Path

# Find the adjacent helper under python -I.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from check_pose import clock, settled_before, settled_history, words

rows = [json.loads(line) for line in open(sys.argv[1], encoding="utf-8")]
results = [r["note"] for r in rows if r.get("note", {}).get("k") == "result"]
if not results:
    print("No results in this record. Finish a rehearsal with the test switch on.")
    sys.exit(1)

failures = 0


def check(ok, words):
    global failures
    print(("  ok    " if ok else "  WRONG ") + words)
    if not ok:
        failures += 1


for r in results:
    ls = r["lineSeconds"]
    flat = r["poses"]
    poses = [flat[i:i + 4] for i in range(0, len(flat), 4)]
    mm = r["moments"]
    moments = [mm[i:i + 5] for i in range(0, len(mm), 5)]
    lim, tlim, slim = r["shiftLimitMm"], r["tiltLimitDeg"], r["stretchLimit"]
    kind = "body" if r["body"] else "head"
    print(f"\n{kind} scan, part {r['part'] + 1}: {len(poses)} lines of {ls:.3f} s, "
          f"limit {lim:.2f} mm / {tlim:.2f} deg, {len(moments)} moments shown")

    check(len(poses) == 256, "the picture has all 256 lines")
    check(sorted(r["order"]) == list(range(len(moments))), "the 'changed it most' order lists every moment once")
    check(all(moments[i][0] <= moments[i][1] < (moments[i + 1][0] if i + 1 < len(moments) else 10**9)
              for i in range(len(moments))), "moments are in time order and do not overlap")

    for n, (start, end, at, size, tilt) in enumerate(moments, 1):
        start, end = int(start), int(end)
        check(abs(at - start * ls) < 1e-6, f"moment {n}: time {clock(at)} = line {start} x {ls:.3f} s")
        check((end - start + 1) * ls >= 0.15 - 1e-9 or kind == "head", f"moment {n}: lasts {(end - start + 1) * ls:.2f} s, at least 0.15 s")
        if kind == "body":
            peak = max(abs(poses[i][1]) for i in range(start, end + 1))
            check(abs(size - peak) < 1e-6, f"moment {n}: size {size:.2f} mm = largest chest movement in its lines")
            check(peak > lim, f"moment {n}: {peak:.2f} mm is above the {lim:.2f} mm limit")
            per = len(poses) // 4
            sec = 2.5 + (start % per) / per * (ls * per)
            print(f"        shown as: Chest moved in hold {start // per + 1}, about {round(sec)} seconds in")
        else:
            frm = settled_before(poses, start, ls, lim, tlim)
            last = min(end + 1, len(poses) - 1)
            big = max(math.hypot(poses[k][0] - frm[0], poses[k][1] - frm[1]) for k in range(start, end + 1))
            big2 = max(big, math.hypot(poses[last][0] - frm[0], poses[last][1] - frm[1]))
            turn = max(abs(poses[k][2] - frm[2]) for k in range(start, end + 1))
            check(any(words(size) == words(x) for x in (big, big2)),
                  f"moment {n}: shown '{words(size)}' = hand '{words(big)}' from where you were settled")
            check(big > lim or turn > tlim, f"moment {n}: {big:.2f} mm / {turn:.2f} deg from where you were settled, above a limit")

    # Nothing big was missed: every jump above the limit between two lines falls inside a shown moment.
    covered = set()
    for start, end, *_ in moments:
        covered.update(range(int(start), int(end) + 1))
    if kind == "body":
        missed = [i for i, p in enumerate(poses) if (abs(p[1]) > lim or (slim > 0 and abs(p[3]) > slim)) and i not in covered]
        holds = 4
        per = len(poses) // holds
        # A run shorter than 0.15 s is allowed to be left out.
        def run_len(i):
            h0, h1 = (i // per) * per, (i // per + 1) * per
            return sum(1 for j in range(h0, h1) if abs(poses[j][1]) > lim) * ls
        missed = [i for i in missed if run_len(i) >= 0.15 - 1e-9]
        check(not missed, f"every line above the limit for 0.15 s or more is in a moment ({len(missed)} missed)")
    else:
        # Every line that moved past the limit from where the person was settled is in a moment.
        def past(i):
            h = settled_history(poses, i, ls, lim, tlim)
            f = lambda q: math.hypot(poses[i][0] - q[0], poses[i][1] - q[1]) > lim or abs(poses[i][2] - q[2]) > tlim
            # Coming back to where you were before the last movement ends that movement; it is not a new one.
            return f(h[-1]) and (len(h) < 2 or f(h[-2]))
        far = [i for i in range(len(poses)) if past(i)]
        out = [i for i in far if i not in covered]
        check(not out, f"every line past the limit from where you were settled is in a moment ({len(far)} lines, {len(out)} outside)")

    w = round(r["waitingMs"] / 1000)
    total = r["waitingMs"] + r["scanningMs"]
    print(f"  shown waiting: {('Paused for %d second%s' % (w, '' if w == 1 else 's')) if w >= 1 else 'none'}; "
          f"waiting share {100 * r['waitingMs'] / total:.0f}%" if total else "  no timing")

print(f"\n{'All numbers match the hand check.' if failures == 0 else f'{failures} numbers do not match.'}")
sys.exit(1 if failures else 0)
