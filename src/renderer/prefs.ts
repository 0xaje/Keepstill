// Settings the running rehearsal reads (spec section 19: "extra time").
// Extra time doubles the pauses between pictures and makes the rest between breath-holds half as long again.

export const prefs = { extraTime: false };

export const pauseScale = (): number => (prefs.extraTime ? 2 : 1);
export const restScale = (): number => (prefs.extraTime ? 1.5 : 1);
