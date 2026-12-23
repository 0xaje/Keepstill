# Hand check for stage 5 (spec section 24: "Numbers match a hand check").
# Reads a numbers-only record made with the test switch (scripts/record-body.ps1) and checks the
# numbers the results screen showed, using plain arithmetic written separately from the app code.
# Usage: python -I scripts/hand_check.py recordings/body-<time>.jsonl
import json
import math
import sys


def clock(s):
    s = max(0, math.floor(s))
    return f"{s // 60}:{s % 60:02d}"


rows = [json.loads(line) for line in open(sys.argv[1], encoding="utf-8")]
results = [r["note"] for r in rows if r.get("note", {}).get("k") == "result"]
if not results:
    print("No results in this record. Finish a rehearsal with the test switch on.")
    sys.exit(1)

failures = 0


def words(mm):
    """The words the screen uses for a distance (spec: say 'about')."""
    return "less than 1 mm" if mm < 1 else f"about {round(mm)} mm"


def settled_history(poses, start, ls, lim, tlim):
    """Every place the person was settled before line `start`, oldest first."""
    out = [poses[0]]
    k = max(3, round(0.5 / ls))
    far = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1]) > lim or abs(a[2] - b[2]) > tlim
    near = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1]) <= lim / 2 and abs(a[2] - b[2]) <= tlim / 2
    i, n = 0, len(poses)
    while i < start:
        if not far(poses[i], out[-1]):
            i += 1
            continue
        j = i
        while j < n:
            if not far(poses[j], out[-1]):
                break
            if j + k <= n and all(near(poses[m], poses[j]) for m in range(j + 1, j + k)):
                out.append(poses[j])
                break
            j += 1
        i = j + 1
    return out


def settled_before(poses, start, ls, lim, tlim):
    """Where the person was settled before line `start`, worked out from scratch.

    Plain rule: you are settled at a line when the next half second of lines all stay within half the
    limits of it. Settled starts at the first line and moves only when you settle somewhere new
    after moving past the limit.
    """
    k = max(3, round(0.5 / ls))
    far = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1]) > lim or abs(a[2] - b[2]) > tlim
    near = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1]) <= lim / 2 and abs(a[2] - b[2]) <= tlim / 2
    settled, i, n = poses[0], 0, len(poses)
    while i < start:
        if not far(poses[i], settled):
            i += 1
            continue
        j = i
        while j < n:
            if not far(poses[j], settled):
                break
            if j + k <= n and all(near(poses[m], poses[j]) for m in range(j + 1, j + k)):
                settled = poses[j]
                break
            j += 1
        i = j + 1
    return settled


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
