/**
 * The roots. One line leaves the mark, and soon it is several, that wander,
 * part and meet. A branch leaves its parent at a narrow angle, begins as thick
 * as the parent is there, thins as it goes and ends as a hair. Three of them
 * go on out of the dark, come together in the middle, and wind into the mark
 * again. Everything is worked out as lines first, then laid down as a map of
 * how far away the nearest line is, how thick it is, how far along it this is,
 * and how late it appears. Ported as it was (`front/elements/roots.js`).
 */
import type { Box, Point } from './boxes';
import { mix, seeded, soft } from './ease';

/** All in the map's own pixels: the page's, with the end of the mark at the top. */
export interface RootPlan {
  W: number;
  H: number;
  k: number;
  /** [y, x]: the way past the words. */
  points: Point[];
  /** Which way the mark's own line was going. */
  lean: number;
  /** Kept clear of. */
  words: readonly Box[];
  /** Half the width of the mark's own line. */
  weight: number;
  /** Where the dark begins and ends. */
  dark: Point;
  /** Where the last words before the sun end. */
  free: number;
  /** Where they wind in; `tail`: the end of its line. */
  sun: { x: number; y: number; R: number; tail: Point };
  phone: boolean;
  gw?: number;
  rows?: number;
  seed?: number;
}
/** Four numbers a point: how far, how far along, how thick, how late. */
export interface RootMap {
  out: Float32Array<ArrayBuffer>;
  gw: number;
  gh: number;
}
export interface Line {
  pts: Point[];
  r: number[];
  late: number;
  s: number;
  main?: boolean;
  grows?: number;
}
export interface Growing {
  rand: () => number;
  step: number;
  k: number;
  words: readonly Box[];
  inWords: (x: number, y: number, room: number) => boolean;
  H: number;
  phone: boolean;
  all: Line[];
  /** Branches of branches of branches. */
  most?: number;
}

/** Through every point, and never past one. */
function through(p: Point[], lean?: number) {
  const n = p.length,
    d: number[] = [],
    m: number[] = [];
  for (let i = 0; i < n - 1; i++)
    d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  for (let i = 0; i < n; i++)
    m.push(
      i === 0
        ? (lean ?? d[0])
        : i === n - 1
          ? 0
          : d[i - 1] * d[i] <= 0
            ? 0
            : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])
    );
  return (y: number) => {
    let i = 0;
    while (i < n - 2 && y > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0],
      t = Math.min(1, Math.max(0, (y - p[i][0]) / h)),
      u = 1 - t;
    return (
      p[i][1] * (1 + 2 * t) * u * u +
      m[i] * h * t * u * u +
      p[i + 1][1] * t * t * (3 - 2 * t) -
      m[i + 1] * h * t * t * u
    );
  };
}
export function roots({
  W,
  H,
  k,
  points,
  lean,
  words,
  weight,
  dark,
  free,
  sun,
  phone,
  gw = 900,
  rows = 8192,
  seed = 11,
}: RootPlan): RootMap {
  const rand = seeded(seed),
    mid = through(points, lean),
    step = 7 * k,
    all: Line[] = [];
  const near = (y: number, x: number) => {
    let c = Math.min(x, W - x);
    for (const [a, b, w, h] of words)
      if (y > b - 16 && y < b + h + 16)
        c = Math.min(c, x < a + w / 2 ? a - x : x - a - w);
    return c;
  };
  const inWords = (x: number, y: number, e: number) =>
    words.some(
      ([a, b, w, h]) => x > a - e && x < a + w + e && y > b - e && y < b + h + e
    );
  const N = phone ? 4 : 5,
    end = sun.y - sun.R * 2.6,
    goal = phone ? [0.2, 0.5, 0.82] : [0.3, 0.51, 0.71];
  // how far apart they may drift at each height: a little beside words, a lot in the open
  const M = Math.ceil((end + 1) / step),
    room = new Float64Array(M + 1);
  for (let i = 0; i <= M; i++) {
    const y = i * step;
    room[i] = Math.max(
      0,
      Math.min(near(y, mid(y)) - (phone ? 9 : 20 * k), W * (phone ? 0.34 : 0.3))
    );
  }
  const every = (o: Float64Array, r: number, least = false) =>
      Float64Array.from(o, (_, i) => {
        let s = 0,
          lo = 1e9;
        for (let j = -r; j <= r; j++) {
          const v = o[Math.min(o.length - 1, Math.max(0, i + j))];
          s += v;
          lo = Math.min(lo, v);
        }
        return least ? lo : s / (2 * r + 1);
      }),
    wide = every(every(every(room, 44, true), 22), 22);
  for (let i = 0; i < N; i++) {
    const f = [0.0021, 0.0027, 0.0018, 0.0031, 0.0024][i],
      g = [0.4, 2.6, 4.4, 1.5, 5.5][i],
      pts: Point[] = [],
      r: number[] = [],
      stop = i < 3 ? end : mix(dark[0], dark[1], i === 3 ? 0.72 : 0.94),
      from = 60 * k + i * 46 * k;
    for (let j = 0; j * step <= stop; j++) {
      const y = j * step,
        s = y / k,
        open = soft(from, from + 620 * k, y) * wide[j],
        w =
          0.62 * Math.sin(s * f + g) +
          0.28 * Math.sin(s * f * 2.7 + g * 2) +
          0.1 * Math.sin(s * f * 6.1 + g * 3);
      let x =
        mid(y) +
        open * w +
        5 * k * Math.sin(s * 0.021 + g) * soft(0, 300 * k, y);
      if (i < 3)
        x = mix(x, W * goal[i] + 34 * k * w, soft(free, dark[1] + 120 * k, y));
      // strong by the mark, then finer; some of them nearly fade away for a while
      const thin = mix(
          weight,
          [2.5, 2.9, 2.3, 1.8, 1.6][i] * k,
          soft(30 * k, 700 * k, y)
        ),
        life =
          0.45 +
          0.55 *
            soft(
              -0.35,
              0.45,
              Math.sin(s * 0.00135 + g * 1.9) + (i === 1 ? 0.5 : 0)
            ),
        deep = 1 + 0.55 * soft(dark[0], dark[0] + 500 * k, y);
      pts.push([x, y]);
      r.push(
        Math.max(
          0.42 * k,
          thin *
            mix(1, life * deep, soft(500 * k, 900 * k, y)) *
            (i < 3 ? 1 : 1 - soft(stop - 420 * k, stop, y))
        )
      );
    }
    if (i < 3) wind(pts, r, i);
    all.push({
      pts,
      r,
      late: 0.12 + 0.22 * ((i * 0.618) % 1),
      s: 0,
      main: true,
    });
  }
  /** Round the sun and in at the end of the mark's own line. */
  function wind(pts: Point[], r: number[], i: number) {
    const { x, y, tail, R } = sun,
      at = Math.atan2(tail[1] - y, tail[0] - x),
      rt = Math.hypot(tail[0] - x, tail[1] - y),
      go = [1.35, 2.5, 3.75][i],
      out = [0.1, 0.17, 0.26][i] * R,
      arc = (q: number): Point => {
        const a = at + q,
          u = q / go,
          e =
            rt +
            (0.16 * R * q) / 6.283 +
            out * u +
            0.018 * R * Math.sin(q * 3 + i * 2.1) * Math.min(1, q);
        return [x + Math.cos(a) * e, y + Math.sin(a) * e];
      };
    const a = pts[pts.length - 1],
      b = pts[pts.length - 4],
      h = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1,
      c = arc(go),
      c2 = arc(go - 0.05),
      h2 = Math.hypot(c2[0] - c[0], c2[1] - c[1]) || 1,
      L = Math.hypot(c[0] - a[0], c[1] - a[1]),
      n = Math.ceil((L * 1.15) / step),
      r0 = r[r.length - 1],
      r1 = 2.5 * k;
    for (let j = 1; j <= n; j++) {
      const t = j / n,
        u = 1 - t,
        m = L * 0.5;
      const on = (e: 0 | 1) =>
        u ** 3 * a[e] +
        3 * u * u * t * (a[e] + ((a[e] - b[e]) / h) * m) +
        3 * u * t * t * (c[e] - ((c2[e] - c[e]) / h2) * m) +
        t ** 3 * c[e];
      pts.push([on(0), on(1)]);
      r.push(mix(r0, r1, t));
    }
    const steps = Math.ceil((go * rt) / step);
    for (let j = 1; j <= steps; j++) {
      pts.push(arc(go * (1 - j / steps)));
      r.push(mix(r1, 3.1 * k, j / steps));
    }
  }
  const grow = grower({ rand, step, k, words, inWords, H, phone, all });
  for (const s of all.slice(0, N)) {
    let side = rand() > 0.5 ? 1 : -1,
      y = 520 * k + rand() * 300 * k;
    while (y < Math.min(end - 200 * k, s.pts[s.pts.length - 1][1])) {
      const j = Math.round(y / step);
      if (j >= s.pts.length - 8) break;
      const deep =
        soft(dark[0] - 200 * k, dark[0] + 260 * k, y) *
        (1 - soft(dark[1] - 160 * k, dark[1] + 60 * k, y));
      if (s.pts[j][1] < end - 160 * k)
        grow(
          s,
          j,
          side,
          mix(150, 560, deep) * (0.6 + rand() * 0.8) * k,
          deep > 0.4 ? 1 : 2
        );
      if (rand() > 0.28) side = -side;
      y += mix(520, 170, deep) * (0.55 + rand() * 0.9) * k;
    }
  }
  return lay(all, { W, H, k, gw, rows });
}

/** Branches, and branches of branches. */
export function grower({
  rand,
  step,
  k,
  words,
  inWords,
  H,
  phone,
  all,
  most = 3,
}: Growing) {
  const grow = (
    parent: Line,
    j: number,
    side: number,
    len: number,
    depth: number
  ): void => {
    const p = parent.pts,
      a = p[j],
      b = p[Math.max(0, j - 3)];
    let x = a[0],
      y = a[1],
      h = Math.atan2(y - b[1], x - b[0]);
    const h0 = h,
      wander = rand() * 6,
      turn = (0.34 + rand() * 0.42) * side,
      n = Math.ceil(len / step),
      pts: Point[] = [[x, y]];
    let bend = 0;
    for (let i = 1; i <= n; i++) {
      const t = i / n,
        want =
          h0 +
          turn * soft(0, 0.42, t) +
          0.3 * Math.sin(i * 0.11 + wander) * t +
          0.16 * Math.sin(i * 0.29 + wander * 2) * t,
        down = Math.PI / 2 + side * (0.5 - 0.35 * t);
      h += (mix(want, down, 0.25 * t) + bend - h) * 0.16;
      const nx = x + Math.cos(h) * step,
        ny = y + Math.sin(h) * step;
      if (
        inWords(
          x + Math.cos(h) * step * 7,
          y + Math.sin(h) * step * 7,
          phone ? 7 : 16 * k
        )
      )
        bend += (words.some(([q, , w]) => x < q + w / 2) ? 0.07 : -0.07) * -1;
      else bend *= 0.94;
      if (inWords(nx, ny, phone ? 5 : 12 * k) || ny > H - 6) break;
      x = nx;
      y = ny;
      pts.push([x, y]);
    }
    if (pts.length < 9) return;
    const r0 = parent.r[j] * (parent.main ? 0.92 : 0.9),
      m = pts.length - 1,
      r = pts.map((_, i) => Math.max(0.3 * k, r0 * (1 - i / m) ** 0.85)),
      me: Line = {
        pts,
        r,
        late: Math.min(0.72, parent.late + 0.08 + rand() * 0.16),
        s: parent.s + j * step,
        grows: 0.3,
      };
    all.push(me);
    if (depth < most) {
      let s = rand() > 0.5 ? 1 : -1;
      for (
        let i = Math.round(m * (0.2 + rand() * 0.16));
        i < m * 0.82;
        i += Math.round(((46 + rand() * 90) * k) / step)
      ) {
        grow(
          me,
          i,
          s,
          len * (0.3 + rand() * 0.3) * (1 - i / m + 0.35),
          depth + 1
        );
        s = -s;
      }
    }
  };
  return grow;
}
/** Lays every line down in one map: how far the nearest one is, how far along it, how thick, how late it comes. */
export function lay(
  all: readonly Line[],
  {
    W,
    H,
    k,
    gw,
    rows,
  }: Pick<RootPlan, 'W' | 'H' | 'k'> & { gw: number; rows: number }
): RootMap {
  const step = 7 * k;
  gw = Math.min(gw, Math.floor((rows * W) / H));
  const c = W / gw,
    gh = Math.ceil(H / c),
    n = gw * gh,
    FAR = 64,
    sd = new Float32Array(n).fill(FAR),
    rad = new Float32Array(n).fill(1),
    path = new Float32Array(n),
    late = new Float32Array(n);
  for (const { pts, r, late: l, s, main, grows = 0 } of all)
    for (let i = 1, m = pts.length; i < m; i++) {
      const [ax, ay] = pts[i - 1],
        bx = pts[i][0] - ax,
        by = pts[i][1] - ay,
        L = bx * bx + by * by || 1,
        P = Math.max(r[i], r[i - 1]) + (main ? 46 * k : 20 * k);
      const x0 = Math.max(0, ((Math.min(ax, pts[i][0]) - P) / c) | 0),
        x1 = Math.min(gw - 1, ((Math.max(ax, pts[i][0]) + P) / c) | 0),
        y0 = Math.max(0, ((Math.min(ay, pts[i][1]) - P) / c) | 0),
        y1 = Math.min(gh - 1, ((Math.max(ay, pts[i][1]) + P) / c) | 0);
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const px = (x + 0.5) * c - ax,
            py = (y + 0.5) * c - ay,
            t = Math.min(1, Math.max(0, (px * bx + py * by) / L)),
            rr = r[i - 1] + (r[i] - r[i - 1]) * t,
            d = Math.hypot(px - bx * t, py - by * t) - rr,
            q = y * gw + x;
          if (d < sd[q]) {
            sd[q] = d;
            rad[q] = rr;
            path[q] = s + (i - 1 + t) * step;
            late[q] = l + (grows * i) / m;
          }
        }
    }
  const out = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    out[i * 4] = sd[i] / 64;
    out[i * 4 + 1] = path[i] / 1000;
    out[i * 4 + 2] = rad[i] / 64;
    out[i * 4 + 3] = late[i];
  }
  return { out, gw, gh };
}
