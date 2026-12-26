/**
 * The same page where there is no WebGL: the same openings in the same wall,
 * from the same sums (`shape.ts`), painted flat. The mist is a wash of light,
 * the stone is one colour, and the tree is the same tree.
 */
import { withBitmap } from '../bitmap';
import { hex, mixed, type Rgb, scaled } from '../colour';
import type { TouchColours } from './colours';
import { outline, type Pair, through } from './shape';
import { ART, lie, type Picture, type Shown, type TouchView } from './view';

interface Loaded extends Picture {
  image: HTMLImageElement | null;
}

/** The grown tree is white on black. Here it becomes a shape of one colour. */
function cutOut(image: ImageBitmap, ink: Rgb): HTMLCanvasElement | null {
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  const g = c.getContext('2d');
  if (!g) return null;
  g.drawImage(image, 0, 0);
  const tree = g.getImageData(0, 0, c.width, c.height);
  const one = hex(ink);
  const [r, gr, b] = [1, 3, 5].map((i) =>
    Number.parseInt(one.slice(i, i + 2), 16)
  );
  for (let i = 0; i < tree.data.length; i += 4)
    tree.data.set([r ?? 0, gr ?? 0, b ?? 0, tree.data[i] ?? 0], i);
  g.putImageData(tree, 0, 0);
  return c;
}

/** Null where not even a flat canvas can be had: the page then stands on its wall. */
export function makePlain(
  canvas: HTMLCanvasElement,
  colours: TouchColours
): TouchView | null {
  const flat = canvas.getContext('2d');
  const spare = document.createElement('canvas');
  const other = spare.getContext('2d');
  if (!flat || !other) return null;
  const g = flat;
  const k = other;
  const pictures = new Map<string, Loaded>();
  let W = 0;
  let H = 0;
  let sharp = 1;
  let trees: HTMLCanvasElement | null = null;
  /** Over when this is let go: what is still on its way is not waited for. */
  const life = new AbortController();

  const trace = (points: readonly Pair[], y: number, dx = 0): Path2D => {
    const path = new Path2D();
    points.forEach(([a, b], i) => {
      if (i) path.lineTo(a + dx, b - y);
      else path.moveTo(a + dx, b - y);
    });
    path.closePath();
    return path;
  };
  const stops = (
    gradient: CanvasGradient,
    all: readonly (readonly [number, string])[]
  ) => {
    for (const [at, colour] of all) gradient.addColorStop(at, colour);
    return gradient;
  };

  /** A practice's line of light. In the dark its words stay pale, so it is dim once it has opened; closed, it is a line that can be seen. */
  function line(o: Shown, front: Path2D): void {
    const tall = o.b - o.t;
    const light = Math.max(
      0.35 * Math.max(0, 1 - tall / 30),
      o.light < 0.25 ? 0.8 * o.light : o.light
    );
    g.globalAlpha = tall > 12 ? 1 : 0.75;
    g.fillStyle = hex(scaled(colours.high, 0.85 * light));
    g.fill(front);
    g.globalAlpha = 1;
  }

  function ground(o: Shown, foot: number, tall: number): void {
    const green = o.air[2];
    if (!green) return;
    const soil = hex(
      green > 0
        ? mixed(scaled(colours.leaf, 0.06), colours.low, 0.4)
        : mixed(colours.high, colours.mid, 0.3)
    );
    g.fillStyle = stops(
      g.createLinearGradient(0, foot - tall * 0.1, 0, foot + tall * 0.9),
      [
        [0, `${soil}00`],
        [0.42, soil],
        [1, soil],
      ]
    );
    g.fillRect(0, foot - tall * 0.1, W, H * 2);
  }

  /** Its soft edges: what is left of a picture inside its part of the opening. */
  function soften(o: Shown, y: number): void {
    if (!o.see || !o.soft) return;
    const [l, t, r, b] = o.see;
    k.globalCompositeOperation = 'destination-in';
    for (const [gradient, long, soft] of [
      [k.createLinearGradient(l, 0, r, 0), r - l, o.soft[0]],
      [k.createLinearGradient(0, t - y, 0, b - y), b - t, o.soft[1]],
    ] as const) {
      const s = Math.min(0.5, soft / long);
      const ink = (a: number) => `rgba(0,0,0,${a})`;
      k.fillStyle = stops(gradient, [
        [0, ink(0)],
        [s * 0.5, ink(0.5)],
        [s, ink(1)],
        [1 - s, ink(1)],
        [1 - s * 0.5, ink(0.5)],
        [1, ink(0)],
      ]);
      k.fillRect(0, 0, W, H);
    }
    if (!o.past) return;
    const [px, py] = o.past;
    k.globalCompositeOperation = 'destination-out';
    k.fillStyle = stops(k.createLinearGradient(px, 0, px + o.soft[0], 0), [
      [0, '#000'],
      [1, 'transparent'],
    ]);
    k.fillRect(0, 0, W, py - y);
    for (let i = 0; i < 24; i++) {
      k.globalAlpha = 1 - (i + 0.5) / 24;
      k.fillRect(0, py - y + (i * o.soft[1]) / 24, W, o.soft[1] / 24);
    }
    k.globalAlpha = 1;
  }

  function picture(o: Shown, y: number): void {
    const image = o.pic?.ready ? (o.pic as Loaded).image : null;
    if (!image || !o.lies) return;
    const [l, t, w, h] = o.lies;
    k.setTransform(sharp, 0, 0, sharp, 0, 0);
    k.globalCompositeOperation = 'copy';
    k.drawImage(image, l, t - y, w, h);
    soften(o, y);
    g.globalAlpha = 0.8 * (o.much ?? 1);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(spare, 0, 0);
    g.setTransform(sharp, 0, 0, sharp, 0, 0);
    g.globalAlpha = 1;
  }

  function opening(o: Shown, y: number, wall: Rgb, front: Path2D): void {
    g.save();
    g.fillStyle = hex(mixed(wall, scaled(colours.clay, 0.5), 0.13));
    g.fill(front);
    g.clip(front);
    // The words change ink where `through` says, so the picture must end there too.
    if (o.side) {
      const all = new Path2D();
      for (const part of through(o, y - 40, y + H + 40))
        all.addPath(trace(part, y));
      g.clip(all);
    } else g.clip(trace(outline(o, y - 40, y + H + 40, 1), y, o.dx));
    const [x, foot, tall, plain] = o.tree;
    const at = tall > 100.5 || plain ? foot - y : H * 0.8;
    const sky = (up: number) =>
      hex(
        scaled(
          mixed(
            colours.high,
            colours.lights[0],
            (o.dawn ?? 0) * (1 - 0.6 * (o.day ?? 0)) * (1 - up) * 0.9
          ),
          0.55 + 0.44 * o.light
        )
      );
    g.fillStyle = stops(g.createLinearGradient(0, at - H, 0, at + H * 0.4), [
      [0, sky(1)],
      [0.39, sky(1)],
      [0.714, sky(0)],
      [1, sky(1)],
    ]);
    g.fillRect(0, 0, W, H);
    ground(o, at, tall);
    picture(o, y);
    if (trees && plain) {
      g.globalAlpha = 0.62 * plain;
      g.drawImage(
        trees,
        x - 0.435 * tall,
        foot - y - tall * 1.049,
        tall,
        tall * 1.111
      );
      g.globalAlpha = 1;
    }
    g.restore();
  }

  return {
    size(width, height, ratio) {
      W = width;
      H = height;
      sharp = Math.min(ratio, 1.5);
      canvas.width = spare.width = Math.round(width * sharp);
      canvas.height = spare.height = Math.round(height * sharp);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    },
    course() {},
    shift() {},
    forget() {},
    ahead: () => 0,
    face: () => Promise.resolve(''),
    async grow(tell) {
      trees = await withBitmap(ART.tree, life.signal, (image) =>
        cutOut(image, colours.drawn)
      );
      tell();
    },
    get(url, tell) {
      const known = pictures.get(url);
      if (known) return known;
      const loaded: Loaded = {
        image: null,
        shape: 1.5,
        ready: false,
        since: 0,
      };
      pictures.set(url, loaded);
      const image = new Image();
      // Without an address it stops loading.
      life.signal.addEventListener('abort', () => image.removeAttribute('src'));
      image.onload = () => {
        Object.assign(loaded, {
          image,
          shape: image.width / image.height,
          ready: true,
          since: performance.now() - 900,
        });
        tell();
      };
      image.src = url;
      return loaded;
    },
    lie,
    draw({ open, y, wall }) {
      g.setTransform(sharp, 0, 0, sharp, 0, 0);
      g.clearRect(0, 0, W, H);
      for (const o of open) {
        const front = trace(outline(o, y - 40, y + H + 40, 0), y, o.dx);
        if (o.line) line(o, front);
        else opening(o, y, wall[0], front);
      }
      return 0;
    },
    destroy() {
      life.abort();
    },
  };
}
