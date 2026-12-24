// ---------- voice cues during a part (spec section 13) ----------------------------------

export type Cue = 'sound_warning' | 'keep_still' | 'halfway' | 'waiting' | 'seeing_again' | 'lost';

/** Decides when each spoken line is due. One instance per part. Never repeats a line without cause. */
export class PartCues {
  private warned = false;
  private started = false;
  private halfway = false;
  private waiting = false;
  private lost = false;

  /**
   * @param phase 'warning' before lines are collected, 'scanning' while they are.
   * @param progress share of lines collected, 0 to 1.
   * @param signal the signal state from StatusTracker.
   */
  update(phase: 'warning' | 'scanning', progress: number, signal: 'seeing' | 'gap' | 'waiting' | 'lost'): Cue[] {
    const out: Cue[] = [];
    if (!this.warned) { this.warned = true; out.push('sound_warning'); }
    if (phase === 'warning') return out;
    if (!this.started) { this.started = true; out.push('keep_still'); }
    const away = signal === 'waiting' || signal === 'lost';
    if (away && !this.waiting) { this.waiting = true; out.push('waiting'); }
    if (signal === 'lost' && !this.lost) { this.lost = true; out.push('lost'); }
    if (!away && this.waiting) { this.waiting = false; this.lost = false; out.push('seeing_again'); }
    if (!this.halfway && progress >= 0.5 && !away) { this.halfway = true; out.push('halfway'); }
    return out;
  }
}

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

export function numberWord(n: number): string {
  return NUMBER_WORDS[n] ?? String(n);
}

export function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The spoken and captioned words for each cue (spec section 13). Never "good job", "failed", "perfect" or "ready". */
export function cueWords(cue: Cue, partSeconds: number): string {
  switch (cue) {
    case 'sound_warning': return 'The noise is about to start.';
    case 'keep_still': return `Keep still. This part lasts ${secondsWords(partSeconds)}.`;
    case 'halfway': return 'Halfway.';
    case 'waiting': return "I can't see you, so the scan is waiting.";
    case 'seeing_again': return 'Seeing you again. The scan carries on.';
    case 'lost': return "I still can't see you. You can wait, or finish here.";
  }
}

/** 45 -> "forty-five seconds", 60 -> "one minute", 75 -> "seventy-five seconds". */
export function secondsWords(s: number): string {
  if (s === 60) return 'one minute';
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  if (s < 13) return `${numberWord(s)} seconds`;
  if (s < 20) return `${['thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'][s - 13]} seconds`;
  const t = tens[Math.floor(s / 10)]!;
  return `${s % 10 === 0 ? t : `${t}-${numberWord(s % 10)}`} seconds`;
}
