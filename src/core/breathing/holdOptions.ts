export interface HoldOptions {
  /** How late the chest trace arrives compared with the real chest, ms. Measured on the first real run: about 1 s. */
  delayMs: number;
  /** Time allowed after "hold" (plus the delay) for the end of the breath out to pass, ms. */
  settleMs: number;
  /** Window over which variation is measured, ms. */
  windowMs: number;
  /** Below this fraction of normal height (after removing the slide) the chest counts as held. */
  holdFraction: number;
  /** Above this fraction a breath is marked. The gap between the two stops flickering. */
  breathFraction: number;
  /** A gap in the trace longer than this makes the hold "not seen", ms. */
  maxGapMs: number;
  /**
   * Share of judged samples Presage must mark reliable. Below it the hold is "not seen (unsure)".
   * Real runs on 22 Dec: correct results came with 100% reliable, wrong ones with 0 to 44%.
   */
  minReliable: number;
}

export const DEFAULT_HOLD: HoldOptions = {
  delayMs: 1000,
  settleMs: 2000,
  windowMs: 2000,
  holdFraction: 0.3,
  breathFraction: 0.45,
  maxGapMs: 300,
  minReliable: 0.8,
};
