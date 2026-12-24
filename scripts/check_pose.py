import math

def clock(s):
    s = max(0, math.floor(s))
    return f"{s // 60}:{s % 60:02d}"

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
