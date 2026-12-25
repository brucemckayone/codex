/**
 * The same day, dark and morning where there is no WebGL: plain colours, and
 * straight edges in the same places. A photograph is still only as bright as
 * the light that falls on it, and still ends where the light does.
 */
import { withBitmap } from '../bitmap';
import { hex, mixed, type Rgb } from '../colour';
import { along, type LightColours } from './colours';
import type { Hung, LightView, Photograph, Seen } from './view';
import { toneOf } from './view';
import { mix, type Sky, smooth } from './way';

/** How many colours lie along the light. */
const STEPS = 48;

interface Held extends Photograph {
  image: HTMLCanvasElement;
}

/** Null where nothing can be painted at all. */
export function makePlain(
  canvas: HTMLCanvasElement,
  colours: LightColours
): LightView | null {
  const g = canvas.getContext('2d', { alpha: false });
  if (!g) return null;
  const life = new AbortController();
  const pictures = new Map<string, Held | null>();
  let W = 1;
  let H = 1;

  /** The colour so far across both edges. a, b: where the day ends and the morning begins. */
  const colourAt = (d: number, a: number, b: number, sky: Sky): Rgb => {
    const day = (by: number) =>
      along(
        colours.dusk,
        mix(
          (by * 0.72) / (W * sky.span) + sky.late * 1.15 - 0.1,
          0.98,
          sky.full
        )
      );
    if (d < a) return day(a - d);
    if (d > b)
      return mixed(
        along(
          colours.dawn,
          ((d - b) * 0.72) / (W * sky.span2) + sky.dawn * 1.15 - 0.1
        ),
        along(colours.dusk, 0.98),
        sky.full
      );
    const ground = mixed(colours.dark, colours.pit, smooth(sky.chill));
    const near = 0.05 * W;
    if (d - a < near)
      return mixed(along(colours.bone, 0.62), ground, (d - a) / near);
    if (b - d < near)
      return mixed(along(colours.red, 0.62), ground, (b - d) / near);
    return ground;
  };
  /** Along the light, from one corner of the screen to the other. */
  function light(sky: Sky): void {
    const long = Math.hypot(sky.fall, 1);
    const end = (H + sky.fall * W) / long;
    const [a, b] = [sky.day / long, sky.morn / long];
    const fill = g?.createLinearGradient(
      0,
      0,
      (sky.fall / long) * end,
      end / long
    );
    if (!g || !fill) return;
    const at = Array.from({ length: STEPS + 1 }, (_, i) => (i / STEPS) * end);
    for (const edge of [a, b]) at.push(edge - 0.5, edge + 0.5);
    for (const d of at.filter((d) => d >= 0 && d <= end).sort((x, y) => x - y))
      fill.addColorStop(d / end, hex(colourAt(d, a, b, sky)));
    g.fillStyle = fill;
    g.fillRect(0, 0, W, H);
  }
  function hang(hung: Hung, { sky, lit, reach }: Seen): void {
    const held = pictures.get(hung.src);
    const [w, h] = [Math.round(hung.w), Math.round(hung.h)];
    const own = document.createElement('canvas');
    own.width = w;
    own.height = h;
    const p = own.getContext('2d');
    if (!g || !held || !p || !w || !h) return;
    const [x, y, wide, high] = hung.cut;
    const { image } = held;
    p.drawImage(
      image,
      x * image.width,
      y * image.height,
      wide * image.width,
      high * image.height,
      0,
      0,
      w,
      h
    );
    p.globalCompositeOperation = 'destination-in';
    // Its edge is the edge of the light, and it goes with it.
    const long = Math.hypot(sky.fall, 1);
    const day = lit[0] > 0.02;
    const edge =
      ((day ? sky.day : sky.morn) - hung.y - sky.fall * hung.x) / long;
    const far = 1.1 * reach * (day ? 1 : -1);
    const [nx, ny] = [sky.fall / long, 1 / long];
    const fall = p.createLinearGradient(
      nx * edge,
      ny * edge,
      nx * (edge + far),
      ny * (edge + far)
    );
    const strong = (0.9 * hung.there * Math.max(...lit)).toFixed(3);
    fall.addColorStop(0, 'transparent');
    fall.addColorStop(0.02, `rgb(0 0 0 / ${strong})`);
    fall.addColorStop(1, 'transparent');
    p.fillStyle = fall;
    p.fillRect(0, 0, w, h);
    const down = p.createLinearGradient(0, 0, 0, h);
    down.addColorStop(0, hung.y > 0 ? 'transparent' : '#000');
    down.addColorStop(0.24, '#000');
    down.addColorStop(0.66, '#000');
    down.addColorStop(1, 'transparent');
    p.fillStyle = down;
    p.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'screen';
    g.drawImage(own, hung.x, hung.y, hung.w, hung.h);
    g.globalCompositeOperation = 'source-over';
  }

  return {
    size(width, high) {
      W = width;
      H = high;
      canvas.width = width;
      canvas.height = high;
    },
    picture(src, come) {
      if (pictures.has(src)) return;
      pictures.set(src, null);
      withBitmap(src, life.signal, (image) => {
        const own = document.createElement('canvas');
        own.width = image.width;
        own.height = image.height;
        own.getContext('2d')?.drawImage(image, 0, 0);
        pictures.set(src, {
          image: own,
          width: image.width,
          height: image.height,
          since: performance.now(),
          ...toneOf(image),
        });
      }).then(come, () => {
        // The light is there without it.
      });
    },
    known: (src) => pictures.get(src) ?? null,
    draw(seen) {
      light(seen.sky);
      for (const hung of seen.pictures) hang(hung, seen);
    },
    destroy() {
      life.abort();
    },
  };
}
