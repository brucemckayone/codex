/**
 * How light falls on what has been laid round you. Plain sums, the same as the
 * shader's (`ground.ts`), so that the page can ask what is really behind a
 * word. PURE. Change one, change both.
 *
 * Everything is in pixels about the middle of the screen, y down. We look
 * straight down.
 */

/** In how many directions an edge is known. */
export const N = 512;
/** How far out an edge is, in each of {@link N} directions from the scene's own middle. */
export type Ring = Float32Array;
export type Point = readonly [number, number];

/** One closed, uneven shape round the middle: all that lies outside it stands higher. */
export interface Layer {
  r: Ring;
  /** The last piece ends again there. */
  out: Ring | null;
  /** How high it stands. */
  H: number;
  /** How much light it gives back, and how much of clay is in it. */
  k: number;
  warm: number;
  /** How far back it swells from its edge. */
  roll: number;
  /** What makes it its own. */
  seed: number;
  /** How near it is on the whole. */
  mean?: number;
  /** A layer, a photograph lying there, or the last piece. */
  kind: 1 | 2 | 3;
  /** It has not been laid yet, and waits out of sight. */
  away?: boolean;
}
/** The ground, lower by one step from y down. The first is everywhere. */
export interface Step {
  y: number;
  H: number;
  k: number;
  seed: number;
}
/** What stands round one point of the ground. */
export interface World {
  c: Point;
  layers: Layer[];
  steps: Step[];
}
/** The way to the light, how high it stands (rise over run), how soft it is, how strong, the sky's own light, and how much of the day has gone. */
export interface Sun {
  x: number;
  y: number;
  e: number;
  w: number;
  I: number;
  A: number;
  dusk: number;
}
export interface Lit {
  /** How much light comes back from there. */
  E: number;
  warm: number;
  /** How much of the sun can be seen from there. */
  seen: number;
  /** What it is: 0 the ground, else the {@link Layer}'s kind. */
  kind: 0 | Layer['kind'];
}

export const clamp = (v: number, a = 0, b = 1): number =>
  Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export function smooth(a: number, b: number, v: number): number {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}
export const TURN = Math.PI * 2;

/** How far out an edge is in the direction of (x, y), and how it leans there. */
function edge(r: Ring, x: number, y: number): { r: number; d: number } {
  const a = ((Math.atan2(y, x) / TURN + 1) % 1) * N;
  const i = Math.floor(a) % N;
  const j = (i + 1) % N;
  return {
    r: mix(r[i], r[j], a - Math.floor(a)),
    d: ((r[j] - r[i]) * N) / TURN,
  };
}
/** The course of a step, x along it. */
export const course = (x: number, seed: number): number =>
  7 * Math.sin(x * 0.0043 + seed * 1.7) +
  3.4 * Math.sin(x * 0.0102 + seed * 4.1) +
  0.8 * Math.sin(x * 0.029 + seed * 7.3);
/** No layer is the same height all along. */
const weight = (x: number, y: number, i: number): number =>
  1 +
  0.24 * Math.sin(x * 0.0051 + y * 0.0023 + i * 1.9) +
  0.18 * Math.sin(y * 0.0087 - x * 0.0031 + i * 3.1);

export function lightAt(
  x: number,
  y: number,
  { c, layers, steps }: World,
  sun: Sun
): Lit {
  const px = x - c[0];
  const py = y - c[1];
  const q = Math.hypot(px, py) || 0.001;
  let z = 0;
  let k = 1;
  let ground = 0;
  steps.forEach((step, i) => {
    if (y <= step.y + (i ? course(x, step.seed) : 0)) return;
    z = step.H;
    k = step.k;
    ground = i;
  });
  const at = layers.map((s) => {
    const e = edge(s.r, px, py);
    const lean = 1 / Math.hypot(1, e.d / Math.max(e.r, 1));
    return {
      /** How far on it this is; less than nothing off it. */
      g: (q - e.r) * lean,
      r: e.r,
      d: e.d,
      lean,
      on: q > e.r && (!s.out || q < edge(s.out, px, py).r),
    };
  });
  let own = -1;
  layers.forEach((s, i) => {
    if (!at[i].on || s.H <= z) return;
    z = s.H;
    k = s.k;
    own = i;
  });

  let seen = 1;
  let sky = 1;
  layers.forEach((s, i) => {
    const rise = s.H - z;
    if (rise <= 0.01) return;
    const up = rise * weight(x, y, s.seed);
    const L = up / sun.e;
    const sx = px + sun.x * L;
    const sy = py + sun.y * L;
    const d = Math.hypot(sx, sy);
    const e = edge(s.r, sx, sy);
    const lean = 1 / Math.hypot(1, e.d / Math.max(e.r, 1));
    const soft = sun.w * L + 1.5;
    let cover = smooth(-0.5, 0.5, ((d - e.r) * lean) / soft);
    // Something thin, held high, hardly dims what is under it.
    if (s.out)
      cover = Math.max(
        0,
        cover - smooth(-0.5, 0.5, ((d - edge(s.out, sx, sy).r) * lean) / soft)
      );
    seen = Math.min(seen, 1 - cover);
    if (at[i].on || s.out) return;
    // Near the middle every side is as near as the next.
    const gap = mix(
      s.mean ?? at[i].r,
      Math.max(0, -at[i].g),
      smooth(0, 0.7, q / at[i].r)
    );
    sky *= 1 - 0.5 * (1 - gap / Math.hypot(gap, up * 1.5));
  });
  if (own < 0 && ground) {
    const g = y - steps[ground].y - course(x, steps[ground].seed);
    const up =
      (steps[ground - 1].H - z) *
      (1 +
        0.55 * Math.sin(x * 0.0062 + ground * 2.7) +
        0.25 * Math.sin(x * 0.017 + ground));
    const L = up * 0.62;
    if (up > 0.05)
      seen = Math.min(
        seen,
        mix(
          1,
          0.25 + 0.75 * smooth(-0.6, 1.4, (g - L * 0.5) / (L + 1.5)),
          clamp(up / 1.5)
        )
      );
    sky *= 1 - 0.5 * (1 - g / Math.hypot(g, up * 1.5));
  }

  // Nothing here is flat: a layer swells up from its edge, more in some places than in others. Away from the light it falls into shade, and facing it, it catches.
  let facing = 1;
  let lip = 0;
  if (own >= 0) {
    const s = layers[own];
    const { g, d, lean } = at[own];
    const a = Math.atan2(py, px);
    const w =
      s.roll *
      (1 +
        0.5 * Math.sin(a * 2 + s.seed * 2.1) +
        0.3 * Math.sin(a * 5 + s.seed));
    const slope = (s.kind > 1 ? 0.4 : 0.7) * Math.exp(-g / w);
    const nx = (px / q + (py / q) * (d / q)) * lean;
    const ny = (py / q - (px / q) * (d / q)) * lean;
    facing = Math.max(
      0,
      (1 - (slope * (nx * sun.x + ny * sun.y)) / Math.max(sun.e, 0.6)) /
        Math.hypot(1, slope)
    );
    lip = Math.exp(-g / 3.2);
  } else {
    const next = steps[ground + 1];
    const down = next ? steps[ground].H - next.H : 0;
    if (next && down > 0.1)
      lip =
        clamp(down / 5) *
        Math.exp(
          -Math.max(0, next.y + course(x, next.seed) - y) /
            (3.4 + 2 * Math.sin(x * 0.0071 + ground * 1.3))
        ) *
        0.9;
  }
  return {
    warm: own < 0 ? 0 : layers[own].warm,
    E:
      (sun.I * seen * facing + sun.A * sky) * k +
      lip * sun.A * 0.7 * Math.sqrt(k),
    seen,
    kind: own < 0 ? 0 : layers[own].kind,
  };
}
