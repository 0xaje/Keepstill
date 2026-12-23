// The voice guide (spec section 13): the computer's own offline speech, with a caption for
// every line. Spoken words never carry information alone: the caption is always shown.
// Recorded prompts may replace system speech later.

export class Voice {
  enabled = true;
  private voice: SpeechSynthesisVoice | null = null;

  constructor(private readonly onCaption: (words: string | null) => void) {
    const pick = () => {
      const all = typeof speechSynthesis === 'undefined' ? [] : speechSynthesis.getVoices();
      // Offline voices only, so nothing leaves the computer.
      const local = all.filter((v) => v.localService && v.lang.toLowerCase().startsWith('en'));
      this.voice = local.find((v) => /en-gb/i.test(v.lang)) ?? local[0] ?? null;
    };
    pick();
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.addEventListener('voiceschanged', pick);
  }

  /** Show the caption and, when the voice is on, speak it. */
  say(words: string): void {
    this.onCaption(words);
    if (!this.enabled || typeof speechSynthesis === 'undefined' || !this.voice) return;
    const u = new SpeechSynthesisUtterance(words);
    u.voice = this.voice;
    u.rate = 0.9;
    u.pitch = 1;
    u.volume = 0.9;
    speechSynthesis.speak(u);
  }

  /** True when an offline voice is available on this computer. */
  get available(): boolean {
    return this.voice !== null;
  }

  /** Silence at once and clear the caption. */
  stop(): void {
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    this.onCaption(null);
  }
}
