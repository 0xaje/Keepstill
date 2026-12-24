// ---------- arguments -----------------------------------------------------------

export const HELP = `
Keepstill stage 0 probe

  npm run probe -- --test <name> [options]

Tests (spec section 22):
  free     Sit and breathe normally. Use for the chest "stable" check.
  still    Sit still (camera jitter). Default 60 s. Run three times.
  move     Slide a printed face, the camera or the chair by --step mm, --trials times.
  holds    35 s settling, then --count breath-holds of --hold seconds, 20 s rest each.
  early    35 s settling, then --count 10 s holds that you break on the "Breathe now" cue.

Options:
  --seconds N        Length for free/still (default 60)
  --step N           Step size in mm for move (3 or 5)
  --trials N         Trials for move (default 10)
  --count N          Holds, 1 to 8 (default 8 for holds, 5 for early)
  --hold N           Hold length 5, 8 or 10 (default 8)
  --pattern out|in   Hold after breathing out (default) or in
  --no-rate          Leave out BREATHING_RATE (only for the stable-flag comparison run)
  --voice            Speak each instruction (Windows system voice)
  --noise            Play a generated low knock sound during the test
  --net              Log which internet addresses this process connects to
  --camera ID        Camera id from --list-cameras (default: system default)
  --list-cameras     List cameras and exit
  --label TEXT       Short note saved in the recording (no personal details)

Stop at any time: Space, Esc, Q or Ctrl+C.
`;
