/**
 * The doorways: hewn, a few sure, straight cuts, standing on the floor. Broad
 * at the head, the head on a slant, the high point never in the middle. PURE.
 *
 * It must stay broad: a pointed one closes with its reflection into an almond,
 * which reads as a body. There are four ways of cutting it, so no two openings
 * in a row are the same.
 */

/** Half its width; how far the floor is below the eye, and its top above. In screens. */
export type Door = readonly [half: number, below: number, above: number];
type Corner = readonly [x: number, y: number];

/** Corners from the bottom left, up and over: x in half widths, y in heights. Every corner turns outward, so each shape is eight flat cuts. */
const CUTS: readonly (readonly Corner[])[] = [
  [
    [-1, 0],
    [-0.96, 0.52],
    [-0.87, 0.84],
    [-0.58, 0.965],
    [0.16, 1],
    [0.75, 0.9],
    [0.93, 0.55],
    [1, 0],
  ],
  [
    [-1, 0],
    [-0.94, 0.46],
    [-0.83, 0.8],
    [-0.46, 0.925],
    [0.36, 1],
    [0.82, 0.93],
    [0.96, 0.6],
    [1, 0],
  ],
  [
    [-0.99, 0],
    [-0.97, 0.63],
    [-0.84, 0.92],
    [-0.3, 1],
    [0.42, 0.955],
    [0.82, 0.82],
    [0.95, 0.45],
    [1, 0],
  ],
  [
    [-1, 0],
    [-0.96, 0.38],
    [-0.88, 0.76],
    [-0.62, 0.935],
    [0.04, 0.99],
    [0.66, 0.985],
    [0.92, 0.7],
    [1, 0],
  ],
];
/** How thick a wall is, in rooms. */
export const THICK = 0.17;

/** wall: which one it is cut in, counted from the start. */
export const cornersOf = (
  [half, below, above]: Door,
  wall: number
): Corner[] => {
  const { length } = CUTS;
  return CUTS[((wall % length) + length) % length].map(([x, y]) => [
    x * half,
    -below + y * (above + below),
  ]);
};

/** The eight cuts of each of the four, as which way it faces and how far out it is: 32 rows for the shader. */
export const planesOf = (door: Door): number[] =>
  CUTS.flatMap((_, wall) => {
    const all = cornersOf(door, wall);
    return all.flatMap(([x, y], i) => {
      const [X, Y] = all[(i + 1) % all.length];
      const long = Math.hypot(X - x, Y - y);
      const [a, b] = [-(Y - y) / long, (X - x) / long];
      return [a, b, a * x + b * y];
    });
  });

/** The opening as a path. size: how many pixels a screen is there; x, y: where the eye looks. */
export function pathOf(
  door: Door,
  wall: number,
  size: number,
  x = 0,
  y = 0
): string {
  const at = cornersOf(door, wall).map(
    ([a, b]) => `${(x + a * size).toFixed(2)} ${(y - b * size).toFixed(2)}`
  );
  return `M${at.join('L')}Z`;
}
