/**
 * The same slabs where there is no WebGL: flat colours and straight washes of
 * light, in the same places. The stone is a still picture there.
 */
import { withBitmap } from '../bitmap';
import { hex, mixed, type Rgb } from '../colour';
import { type BetweenColours, hourOf } from './colours';
import type { CutRow, FaceRow, Seen, Shape, Two } from './slabs';
import type { BetweenView, Lit, Painted } from './view';

/** A photograph is kept this large each way, whatever its shape. */
const KEPT = 768;
/** How finely the edge of the practices' own light is drawn. */
const STEPS = 48;
const ORDER: Record<Shape['kind'], number> = {
  light: 0,
  cut: 1,
  face: 2,
  stone: 3,
};

interface Held {
  image: HTMLCanvasElement;
  wide: number;
  since: number;
}

/** come: a picture of the stone is there. Null where nothing can be painted at all. */
export function makePlain(
  canvas: HTMLCanvasElement,
  colours: BetweenColours,
  come: () => void
): BetweenView | null {
  const context = canvas.getContext('2d');
  if (!context) return null;
  const g = context;
  const life = new AbortController();
  const pictures = new Map<string, Held | null>();
  const stones: { rough: number; image: HTMLImageElement }[] = [];
  let scale = 1;
  import('./stills')
    .then(({ STILLS }) => {
      for (const [rough, src] of STILLS) {
        const image = new Image();
        image.onload = () => {
          if (life.signal.aborted) return;
          stones.push({ rough, image });
          come();
        };
        image.src = src;
      }
    })
    .catch(() => {
      // The slabs are there without it.
    });

  /* ── Colours ── */
  const { face, deep, warm, day } = colours;
  const css = (c: Rgb, there = 1) =>
    hex(c) +
    Math.round(255 * Math.min(1, Math.max(0, there)))
      .toString(16)
      .padStart(2, '0');
  const each = (c: Rgb, f: (v: number, i: number) => number): Rgb => [
    f(c[0], 0),
    f(c[1], 1),
    f(c[2], 2),
  ];
  const times = (c: Rgb, k: number) => each(c, (v) => v * k);
  /** The stone with so much light on it. */
  const stone = (t: number): Rgb => {
    const x = Math.min(1, Math.max(0, (t - 0.02) / 0.48));
    const pale = t > 0.3;
    const k = pale ? (1 - t) ** 1.3 : 1 - x * x * (3 - 2 * x);
    return each(
      face,
      (v, i) => v * t * (1 + ((pale ? warm : deep)[i] - 1) * k)
    );
  };
  const lit = (hour: number) => {
    const h = hourOf(day, hour);
    return each(face, (v, i) => v * h[i]);
  };

  /* ── Shapes ── */
  const flat = ([x, y, z]: Seen): Two => {
    const away = Math.max(z, 1);
    return [x / away, y / away];
  };
  const between = (a: Seen, b: Seen, k: number): Seen => [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
  /** A point of a slab, so far along it, in a row. */
  const along = ({ a, b, A, B }: FaceRow, u: number): Seen =>
    between(A, B, Math.min(1, Math.max(0, (u - a) / (b - a || 1))));
  function path(points: readonly Two[]): void {
    g.beginPath();
    points.forEach(([x, y], i) => {
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    });
    g.closePath();
  }
  function strip<R>(rows: readonly R[], a: (r: R) => Seen, b: (r: R) => Seen) {
    path([
      ...rows.map((r) => flat(a(r))),
      ...rows.map((r) => flat(b(r))).reverse(),
    ]);
  }
  function wash(
    [x0, y0]: Two,
    [x1, y1]: Two,
    stops: readonly (readonly [number, string])[]
  ): CanvasGradient {
    const none = x1 === x0 && y1 === y0;
    const fill = g.createLinearGradient(x0, y0, none ? x1 + 1 : x1, y1);
    for (const [at, colour] of stops) fill.addColorStop(at, colour);
    return fill;
  }
  function fill(style: string | CanvasGradient): void {
    g.fillStyle = style;
    g.fill();
  }

  /* ── What there is ── */
  function cut(one: Painted, rows: readonly CutRow[], side: -1 | 1): void {
    const front = (r: CutRow) => (side < 0 ? r.FL : r.FR);
    const back = (r: CutRow) => (side < 0 ? r.BL : r.BR);
    const middle = rows[rows.length >> 1];
    const from: Two = [flat(front(middle))[0], 0];
    const to: Two = [flat(back(middle))[0], 0];
    strip(rows, front, back);
    const { skin, before, hue, power } = one;
    if (side > 0) {
      const near = lit(hue * (skin.turn ? 0.1 : 1));
      fill(
        wash(from, to, [
          [0, css(times(near, power))],
          [1, css(hourOf(day, hue * 0.3))],
        ])
      );
      return;
    }
    // One broken face looks at the light, and this one away from it.
    const t = before.tone;
    const full = skin.full ?? 0;
    const shade: Rgb =
      t > 0.3 ? each(face, (v, i) => v * t * 0.26 * warm[i]) : stone(t * 0.12);
    fill(
      wash(from, to, [
        [0, css(mixed(stone(t * 0.93), face, full))],
        [0.8, css(mixed(shade, times(face, 0.62), full))],
      ])
    );
  }
  function wall(
    one: Painted,
    rows: readonly FaceRow[],
    { W, H }: { W: number; H: number },
    seen: (src: string) => number
  ): void {
    const { shape, skin, hue, power } = one;
    strip(
      rows,
      (r) => r.A,
      (r) => r.B
    );
    fill(css(stone(skin.tone)));
    const gap = shape.left?.g;
    if (!gap?.front) return;
    g.save();
    g.clip();
    const middle = rows[rows.length >> 1];
    const from = flat(middle.A);
    const full = skin.full ?? 0;
    const bright = rows.filter((r) => r.reach > 1);
    const end = (r: FaceRow) => along(r, r.a + r.reach);
    if (skin.turn) {
      const far = flat(along(middle, middle.a + 1.6 * W));
      const at = (k: number) => css(lit(hue * k));
      fill(
        wash(
          [from[0], H],
          [far[0], 0],
          [
            [0, at(0.7)],
            [0.35, at(0.25)],
            [0.7, at(0.06)],
            [1, at(0.03)],
          ]
        )
      );
    } else if (bright.length) {
      const far = flat(end(bright[bright.length >> 1]));
      let last = full ? 1 : 0.72;
      if (skin.tone < 0.2) last = 0;
      strip(bright, (r) => r.A, end);
      fill(
        wash(
          [from[0], 0],
          [Math.max(from[0] + 1, far[0]), 0],
          [
            [0, css(lit(hue), power)],
            [1, css(lit(hue + (full ? 0 : 0.3)), power * last)],
          ]
        )
      );
    }
    const held = skin.picture && !skin.turn ? pictures.get(skin.picture) : null;
    if (held && skin.picture && bright.length) {
      g.save();
      strip(bright, (r) => r.A, end);
      g.clip();
      g.globalCompositeOperation = 'multiply';
      g.globalAlpha = 0.6 * seen(skin.picture);
      const wide = held.wide * H;
      const room = skin.wide ?? Math.min(gap.reach, wide);
      g.drawImage(held.image, from[0] + room / 2 - wide / 2, 0, wide, H);
      g.restore();
    }
    if (skin.lit) own(skin.lit, rows, skin.tone, H);
    g.restore();
  }
  /** The light that belongs to the practices. */
  function own(
    { way, start = 0, hue, power, at }: Lit,
    rows: readonly FaceRow[],
    tone: number,
    H: number
  ): void {
    const [top, foot] = [rows[0], rows[rows.length - 1]];
    const on = (u: number, y: number): Two => {
      const t = (y - (H / 2 - top.v)) / (top.v - foot.v);
      return flat(
        between(along(top, u), along(foot, u), Math.min(1, Math.max(0, t)))
      );
    };
    const [p0, p1] = [at[0][0], at[at.length - 1][0]];
    const points = Array.from({ length: STEPS + 1 }, (_, i): Two => {
      const p = p0 + ((p1 - p0) * i) / STEPS;
      const reach = reachOf(at, p);
      if (way === 0) return on(start + reach, H / 2 - p);
      return on(p, way === 1 ? reach : H - reach);
    });
    let back: Two[];
    if (way === 0) back = [on(start, H / 2 - p1), on(start, H / 2 - p0)];
    else {
      const y = (way === 1 ? -0.2 : 1.2) * H;
      back = [on(p1, y), on(p0, y)];
      if (way === 2) {
        points[0] = [points[0][0], on(p0, y)[1]];
        points[STEPS] = [points[STEPS][0], on(p1, y)[1]];
      }
    }
    path([...points, ...back]);
    const colour = lit(hue);
    const stops = [
      [0, css(colour, power)],
      [1, css(colour, tone < 0.2 ? 0 : power)],
    ] as const;
    const ys = points.map(([, y]) => y);
    if (way === 0)
      fill(
        wash([back[0][0], 0], [Math.max(...points.map(([x]) => x)), 0], stops)
      );
    else if (way === 1) fill(wash([0, 0], [0, Math.max(...ys)], stops));
    else fill(wash([0, H], [0, Math.min(...ys)], stops));
  }
  function still({ shape }: Painted, F: number): void {
    if (shape.kind !== 'stone' || !stones.length) return;
    const { hold, at } = shape;
    const [x, y] = flat(at);
    const r = (hold.r * F) / at[2];
    const want = hold.free ? 2 : hold.w;
    const off = (rough: number) => Math.abs(rough - want);
    const { image } = stones.reduce((a, b) =>
      off(b.rough) < off(a.rough) ? b : a
    );
    if (hold.free) {
      const [cx, cy] = [x - 0.45 * r, y + 0.28 * r];
      const shade = g.createRadialGradient(cx, cy, 0.3 * r, cx, cy, 1.12 * r);
      shade.addColorStop(0, 'rgb(48 20 14 / .36)');
      shade.addColorStop(1, 'rgb(48 20 14 / 0)');
      g.fillStyle = shade;
      g.fillRect(cx - 1.2 * r, cy - 1.2 * r, 2.4 * r, 2.4 * r);
    }
    g.drawImage(image, x - 1.3 * r, y - 1.3 * r, 2.6 * r, 2.6 * r);
  }

  return {
    size(width, high, sharp) {
      canvas.width = Math.round(width * sharp);
      canvas.height = Math.round(high * sharp);
      scale = sharp;
    },
    picture(src, ready) {
      if (pictures.has(src)) return;
      pictures.set(src, null);
      withBitmap(src, life.signal, (bitmap) => {
        const image = document.createElement('canvas');
        image.width = image.height = KEPT;
        image.getContext('2d')?.drawImage(bitmap, 0, 0, KEPT, KEPT);
        pictures.set(src, {
          image,
          wide: bitmap.width / bitmap.height,
          since: performance.now(),
        });
      }).then(ready, () => {
        // The slab is there without it.
      });
    },
    since: (src) => pictures.get(src)?.since ?? null,
    draw(all, frame, seen) {
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.clearRect(0, 0, frame.W, frame.L);
      const shapes = [...all].sort(
        (a, b) => ORDER[a.shape.kind] - ORDER[b.shape.kind]
      );
      for (const one of shapes) {
        const { shape } = one;
        if (shape.kind === 'face') wall(one, shape.rows, frame, seen);
        else if (shape.kind === 'cut') cut(one, shape.rows, shape.side);
        else if (shape.kind === 'stone') still(one, frame.F);
        else {
          strip(
            shape.rows,
            (r) => r.BL,
            (r) => r.BR
          );
          // Where it is as wide as the page, words stand in it: there it is the stone's own cream.
          const own = 0.3 + 0.63 * (one.skin.full ?? 0);
          fill(
            css(
              each(
                hourOf(day, one.hue * 0.3),
                (v, i) => v * (1 + (face[i] - 1) * own)
              )
            )
          );
        }
      }
    },
    destroy() {
      life.abort();
    },
  };
}
/** How far it gets at a place, with nothing sharp in it. */
function reachOf(at: readonly Two[], p: number): number {
  let reach = at[0][1];
  for (let i = 1; i < at.length; i++) {
    const [p0, r0] = at[i - 1];
    const [p1, r1] = at[i];
    if (p <= p0) break;
    const t = Math.min(1, (p - p0) / (p1 - p0 || 1));
    reach = r0 + (r1 - r0) * t * t * (3 - 2 * t);
  }
  return reach;
}
