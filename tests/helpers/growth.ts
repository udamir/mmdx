// How much longer a 4× input takes than the 1× one, measured so that a busy machine does not decide the result: both
// inputs are warmed up first, then run in turns (small, big, small, big…) so both see the same load, and each keeps its
// best time. Linear code gives about 4, quadratic about 16; tests compare against 8, the midpoint.

export interface GrowthOptions {
  /** Timed runs of each input (default 7). */
  runs?: number;
  /** Below this many ms the small input is within timer noise and the ratio is reported as 0 (default 2). */
  floor?: number;
}

export function growthRatio(small: () => unknown, big: () => unknown, { runs = 7, floor = 2 }: GrowthOptions = {}): number {
  small();
  big();
  let s = Infinity, b = Infinity;
  for (let i = 0; i < runs; i++) {
    let t = performance.now();
    small();
    s = Math.min(s, performance.now() - t);
    t = performance.now();
    big();
    b = Math.min(b, performance.now() - t);
  }
  return s < floor ? 0 : b / s;
}

/** The ratio that separates linear (≈4) from quadratic (≈16) growth for a 4× input. */
export const LINEAR_LIMIT = 8;
