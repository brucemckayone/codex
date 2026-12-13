/**
 * The motion language's springs for script (Codex-4mxee.4.1): the same
 * curves as `--ease-quick`, `--ease-settle` and `--ease-travel` in
 * `styles/tokens/motion.css`, so a Svelte transition and a CSS transition
 * move alike. `springs.test.ts` reads the stylesheet and holds the two equal.
 *
 * Svelte's transitions take milliseconds and an easing function, never a
 * CSS token, so a sheet that flies in reads its spring here. Each spring's
 * points are its curve sampled at equal steps, exactly as CSS `linear()`
 * reads them.
 */

export interface Spring {
  /** Milliseconds for the curve to rest (`--duration-<name>`). */
  readonly duration: number;
  /** The curve sampled at equal steps from 0 to 1 (`--ease-<name>`). */
  readonly points: readonly number[];
}

export const SPRINGS = {
  quick: {
    duration: 352,
    points: [
      0, 0.02, 0.068, 0.135, 0.21, 0.288, 0.365, 0.438, 0.507, 0.57, 0.627,
      0.678, 0.723, 0.763, 0.797, 0.827, 0.853, 0.876, 0.895, 0.911, 0.925,
      0.937, 0.947, 0.956, 0.963, 0.969, 0.974, 0.978, 0.982, 0.985, 0.987,
      0.99, 0.991, 0.993, 0.994, 0.995, 0.996, 0.997, 0.997, 0.998, 1,
    ],
  },
  settle: {
    duration: 486,
    points: [
      0, 0.018, 0.064, 0.129, 0.204, 0.284, 0.365, 0.445, 0.519, 0.589, 0.652,
      0.708, 0.758, 0.802, 0.839, 0.871, 0.898, 0.921, 0.94, 0.955, 0.967,
      0.977, 0.985, 0.991, 0.995, 0.999, 1.001, 1.003, 1.004, 1.005, 1.005,
      1.005, 1.005, 1.005, 1.004, 1.004, 1.003, 1.003, 1.003, 1.002, 1,
    ],
  },
  travel: {
    duration: 620,
    points: [
      0, 0.019, 0.068, 0.134, 0.208, 0.286, 0.363, 0.436, 0.505, 0.568, 0.625,
      0.676, 0.721, 0.761, 0.795, 0.826, 0.852, 0.874, 0.894, 0.91, 0.924,
      0.936, 0.946, 0.955, 0.962, 0.968, 0.974, 0.978, 0.982, 0.985, 0.987,
      0.989, 0.991, 0.993, 0.994, 0.995, 0.996, 0.996, 0.997, 0.998, 1,
    ],
  },
} as const satisfies Record<string, Spring>;

/** `--duration-fade`: what only appears or goes. */
export const FADE_MS = 160;

/**
 * An easing function for a Svelte transition: the spring's points joined by
 * straight lines, as CSS `linear()` joins them.
 */
export function springEasing(spring: Spring): (t: number) => number {
  const { points } = spring;
  const steps = points.length - 1;
  return (t: number) => {
    if (t <= 0) return points[0] ?? 0;
    if (t >= 1) return points[steps] ?? 1;
    const at = t * steps;
    const i = Math.floor(at);
    const from = points[i] ?? 0;
    const to = points[i + 1] ?? 1;
    return from + (to - from) * (at - i);
  };
}
