/**
 * Where the day, the dark and the morning are, for each place in the page.
 * PURE: `light.ts` reads the page and puts these at its heights.
 *
 * You start in the day. The dark comes up from the far corner and you pass
 * through it, and on its other side it is morning. Both edges are given by
 * where they meet the left side of the screen: the day is above its own, the
 * morning below, and between them is the dark. There is no other shape.
 */
export interface Sky {
  /** Where the day's edge and the morning's meet the left side, in pixels from the top of the screen. */
  day: number;
  morn: number;
  /** How steep both are. */
  fall: number;
  /** How near you are, in screens' widths: it sizes the wear on them. */
  near: number;
  /** How much of the day is left; how far the morning has come. */
  late: number;
  dawn: number;
  /** How deep the colours of each go, in screens' widths. */
  span: number;
  span2: number;
  /** How red the morning makes the dark, how cold the dark is, and how much there is nothing but light. */
  red: number;
  chill: number;
  full: number;
  /** How far light falls on a picture, in screens' widths. */
  reach: number;
  /** How far your own warmth can be seen. In full day hardly at all: nothing about it changes, only the light around it. */
  show: number;
}
export interface Window {
  W: number;
  H: number;
  /** Set as a phone's page. */
  narrow: boolean;
}
export type Place =
  | 'open'
  | 'why'
  | 'soon'
  | 'mid'
  | 'low'
  | 'guide'
  | 'rise'
  | 'great'
  | 'came'
  | 'day';

export const clamp = (v: number, a = 0, b = 1): number =>
  Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (t: number): number => {
  const v = clamp(t);
  return v * v * (3 - 2 * v);
};

/**
 * How much of pale words is there as they come up from below, 0 to 1: nothing
 * while a line of them still reaches into the morning, where nobody can read
 * it. y: how far down the screen they are moved.
 */
export function clearOfMorning(
  { morn, fall, near }: Sky,
  lines: readonly { r: number; b: number }[],
  y: number,
  W: number
): number {
  const room = lines.map(({ r, b }) => morn - (y + b + fall * r));
  return smooth(Math.min(...room) / (0.09 * near * W) + 0.5);
}

/** Nothing but the dark, with whatever is said of it. */
export function dark(
  { W, H, narrow }: Window,
  fall: number,
  near: number,
  more: Partial<Sky> = {}
): Sky {
  return {
    day: -0.2 * H,
    morn: H + fall * W + 0.2 * H,
    fall,
    near,
    late: 0.1,
    dawn: 0.6,
    span: 0.58,
    span2: 0.58,
    red: 0,
    chill: 0,
    full: 0,
    reach: narrow ? 0.75 : 0.3,
    show: 1,
    ...more,
  };
}

/** t: how far through that place, or, by day, how high the light is. many: a portal of many stages keeps the day longer. */
export function skyOf(place: Place, screen: Window, t = 0, many = false): Sky {
  const { W, H, narrow } = screen;
  // One whole screen's width along an edge, on a wide screen and on a phone.
  const wide = 1.7 * W;
  const slim = 1.1 * W;
  const of = (fall: number, near: number, more?: Partial<Sky>) =>
    dark(screen, fall, near, more);
  switch (place) {
    case 'open':
      return narrow
        ? of(1.1, 1.6, {
            day: 0.63 * H + slim,
            late: 0.38,
            span: 0.5,
            show: 0.16,
          })
        : of(1.7, 1, { day: 1.15 * wide, late: 0.38, span: 0.27, show: 0.16 });
    case 'why':
      return narrow
        ? of(0.9, 1.5, {
            day: 0.57 * H + 0.9 * W,
            late: 0.38,
            span: 0.55,
            show: 0.26,
          })
        : of(1.7, 1, { day: 0.94 * wide, late: 0.38, span: 0.3, show: 0.26 });
    case 'soon':
      return narrow
        ? of(1, 1.1, { day: 0.6 * H + W, late: 0.38, span: 0.6, show: 0.3 })
        : of(1.7, 0.9, { day: 0.85 * wide, late: 0.38, span: 0.32, show: 0.3 });
    case 'mid': {
      const chill = 0.2 + 0.3 * t;
      const show = mix(0.72, 0.95, t);
      return narrow
        ? of(1, 0.8, {
            day: mix(0.26, 0.12, t) * H,
            late: 0.36,
            span: 0.45,
            chill,
            reach: 0.75,
            show,
          })
        : of(1.7, 0.6, {
            day: mix(many ? 0.4 : 0.29, 0.12, t) * wide,
            late: 0.34,
            span: 0.27,
            chill,
            show,
          });
    }
    case 'low':
      return narrow ? of(0.8, 0.4, { chill: 1 }) : of(1.7, 0.25, { chill: 1 });
    // The first light of the morning falls on the one who went first.
    case 'guide':
      return narrow
        ? of(1.1, 1, {
            morn: 0.57 * H + slim,
            dawn: 0.44,
            red: 0.6,
            span2: 0.32,
            reach: 1.2,
          })
        : of(1.7, 0.6, {
            morn: Math.max(wide, 0.93 * H + 1.054 * W),
            dawn: 0.32,
            red: 0.6,
            span2: 0.2,
            reach: 0.44,
          });
    case 'rise':
      return narrow
        ? of(1.1, 1.4, {
            morn: 0.43 * H + slim,
            dawn: 0.2,
            red: 1,
            span2: 0.55,
            reach: 0.95,
          })
        : of(1.7, 0.8, {
            morn: Math.max(0.93 * wide, 0.93 * H + 0.935 * W),
            dawn: 0.16,
            red: 1,
            span2: 0.3,
            reach: 0.4,
          });
    case 'great':
      return narrow
        ? of(1.1, 2.2, {
            morn: mix(0.59, 0.55, t) * H,
            dawn: 0.02 + 0.5 * t,
            red: 1 - 0.2 * t,
            span2: mix(0.95, 0.65, t),
          })
        : of(1.7, 1.2, {
            morn: Math.max(mix(0.531, 0.49, t) * wide, 0.2 * H + 0.714 * W),
            dawn: 0.42 * t,
            red: 1 - 0.2 * t,
          });
    case 'came':
      return narrow
        ? of(1.1, 2.4, { morn: 0.24 * H, dawn: 0.52, red: 0.5, span2: 0.7 })
        : of(1.7, 1.3, { morn: 0.2 * wide, dawn: 0.52, red: 0.5, span2: 0.42 });
    case 'day':
      return of(narrow ? 1.1 : 1.7, narrow ? 2.4 : 1.3, {
        morn: -0.25 * H,
        dawn: t,
        red: 0.4,
        span2: narrow ? 0.7 : 0.42,
      });
  }
}

/** A sky at a height of the page. */
export type Stop = readonly [y: number, sky: Sky];
/** What is seen of the edges grows and shrinks by the same share at every step. */
const STEADY = new Set<keyof Sky>(['near', 'span', 'span2', 'reach']);
/** Between two places the edges move as the page does, evenly. */
const EVEN = new Set<keyof Sky>(['day', 'morn', 'fall', 'full']);

/** stops: from the top of the page down. */
export function skyAt(stops: readonly Stop[], y: number): Sky {
  let i = 0;
  while (i < stops.length - 1 && stops[i + 1][0] <= y) i++;
  const [y0, a] = stops[i];
  const [y1, b] = stops[i + 1] ?? stops[i];
  if (y <= y0 || a === b) return a;
  const along = (y - y0) / (y1 - y0);
  const t = smooth(along);
  const out = { ...a };
  for (const key of Object.keys(a) as (keyof Sky)[])
    out[key] = STEADY.has(key)
      ? a[key] * (b[key] / a[key]) ** t
      : mix(a[key], b[key], EVEN.has(key) ? along : t);
  return out;
}
