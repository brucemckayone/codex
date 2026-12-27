/**
 * A creator's photograph, drawn in the page's own lines and in its own
 * colours. The lines run as steeply as its stage is deep. In the middle they
 * are heavy enough to close, so it is the photograph; towards its edges they
 * grow finer and part, so it has no frame. The page's light falls on it: it
 * goes down into the dark with the ground, and in the dark it is a dark
 * picture.
 */
import { fileFor, withBitmap } from '../bitmap';
import { type GatheringColours, thin } from './colours';
import { clamp, ease, hatch, wander } from './lines';
import type { PictureRole } from './scene';

/** All in shares of its place, from its top left. */
type Share = (x: number, y: number, phone: boolean) => number;
interface How {
  /** In bone, on the dark; else in the colour of the page. */
  pale?: true;
  pitch: number;
  angle?: number;
  /** Where it is, and where it fades. */
  fade: Share;
  /** Closes the lines, picture or not: that is how the ground goes dark. */
  ground?: (y: number) => number;
  /** How much of the dark lies on it. */
  dim?: number;
  /** How it ends at its foot. */
  foot?: (y: number) => number;
}
const rise = (a: number, b: number, x: number) => ease((x - a) / (b - a));
const PLUMB = Math.PI / 2;
/** Strong at the left, and gone by `to` from the right. On a phone it has the whole width. */
const left = (phone: boolean, x: number, to: number) =>
  phone ? 1 : rise(0, to, 1 - x);
const HOW: Record<PictureRole, How> = {
  cross: {
    pitch: 6.4,
    fade: (x, y, phone) =>
      left(phone, x, 0.5) *
      rise(0, phone ? 0.5 : 0.4, y) *
      (phone ? (1 - rise(0.86, 1, x) * 0.8) * (1 - rise(0.8, 1, y)) : 1),
  },
  down: {
    pitch: 6.6,
    angle: PLUMB,
    fade: (_, y) => rise(0, 0.28, y),
    ground: (y) => rise(0.42, 0.99, y),
  },
  deep: {
    pale: true,
    dim: 0.24,
    pitch: 6.4,
    angle: PLUMB,
    fade: (x, y, phone) =>
      left(phone, x, 0.5) * rise(0, 0.28, y) * (1 - rise(0.7, 1, y)),
  },
  guide: {
    pale: true,
    dim: 0.12,
    pitch: 3.5,
    angle: PLUMB,
    fade: (x, y, phone) =>
      left(phone, x, 0.2) * rise(0, 0.16, y) * (1 - rise(0.82, 1, y)),
  },
  day: {
    pitch: 3.5,
    fade: (x, y) =>
      rise(0, 0.16, x) *
      (1 - rise(0.84, 1, x)) *
      rise(0, 0.16, y) *
      (1 - rise(0.82, 1, y)),
  },
  return: {
    pitch: 6,
    fade: (x, y, phone) => (phone ? 1 : rise(0, 0.52, x)) * rise(0, 0.42, y),
    foot: (y) => 1 - rise(0.8, 1, y),
  },
};
const PEOPLE: ReadonlySet<PictureRole> = new Set(['guide', 'day']);

export interface Engraving {
  src: string | null;
  role: PictureRole;
  /** Its place, in pixels. */
  w: number;
  h: number;
  angle?: number;
  over?: boolean;
  u: number;
  phone: boolean;
}

/** Left, top, width, height: the part of a picture that fills this place, from its middle. A person's is higher up, where the face is. */
function cut(
  image: ImageBitmap,
  { w, h, role }: Engraving
): [number, number, number, number] {
  const k = Math.min(image.width / w, image.height / h);
  return [
    (image.width - w * k) / 2,
    (image.height - h * k) * (PEOPLE.has(role) ? 0.22 : 0.5),
    w * k,
    h * k,
  ];
}

/** The picture's light, from 0 to 1, small and soft: a line can say no more than that. */
function lightOf(image: ImageBitmap, it: Engraving) {
  const { w, h, phone, role } = it;
  const fine = phone ? 1.6 : 3;
  const W = Math.max(8, Math.round(w / fine));
  const H = Math.max(8, Math.round(h / fine));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  if (!c) return null;
  c.imageSmoothingQuality = 'high';
  c.drawImage(image, ...cut(image, it), 0, 0, W, H);
  const { data } = c.getImageData(0, 0, W, H);
  const light = new Float32Array(W * H);
  for (let i = 0; i < light.length; i++)
    light[i] =
      0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2];
  const sorted = Float32Array.from(light).sort();
  const low = sorted[Math.floor(sorted.length * 0.02)];
  const high = Math.max(low + 24, sorted[Math.floor(sorted.length * 0.98)]);
  for (let i = 0; i < light.length; i++)
    light[i] = clamp((light[i] - low) / (high - low));
  if (PEOPLE.has(role)) near(light, W, H);
  return (x: number, y: number): number => {
    const column = clamp(Math.floor((x / w) * W), 0, W - 1);
    const row = clamp(Math.floor((y / h) * H), 0, H - 1);
    return light[row * W + column];
  };
}

/** The mean of what is within r of each place along one way. */
function softened(
  from: Float32Array,
  to: Float32Array,
  long: number,
  rows: number,
  r: number,
  at: (x: number, y: number) => number
): void {
  for (let y = 0; y < rows; y++) {
    let sum = 0;
    let count = 0;
    for (let x = -r; x < long; x++) {
      if (x + r < long) {
        sum += from[at(x + r, y)];
        count++;
      }
      if (x - r - 1 >= 0) {
        sum -= from[at(x - r - 1, y)];
        count--;
      }
      if (x >= 0) to[at(x, y)] = sum / count;
    }
  }
}
/** So that a person is never only an outline: each place is seen against what is round it, and the darkest hair still has its own light. */
function near(light: Float32Array, W: number, H: number): void {
  const soft = (r: number) => {
    const half = new Float32Array(light.length);
    const out = new Float32Array(light.length);
    softened(light, half, W, H, r, (x, y) => y * W + x);
    softened(half, out, H, W, r, (y, x) => y * W + x);
    return out;
  };
  const wide = soft(Math.round(W / 14));
  const fine = soft(Math.max(1, Math.round(W / 60)));
  for (let i = 0; i < light.length; i++) {
    const l = light[i] * 0.6 + fine[i] * 0.4;
    const d = l - wide[i];
    light[i] = Math.min(
      0.86,
      clamp(
        0.13 +
          0.54 * Math.max(0, l) ** 0.62 +
          (d > 0 ? (d * 0.4) / (wide[i] * 0.6 + 0.07) : d * 0.26)
      )
    );
  }
}

/** How many of the screen's own dots a pixel of it is drawn with. */
const sharpOf = ({ phone }: Engraving): number =>
  Math.min(phone ? 3 : 2, devicePixelRatio || 1);

function engraved(
  canvas: HTMLCanvasElement,
  image: ImageBitmap | null,
  it: Engraving,
  { line, night, bone }: GatheringColours
): void {
  const { role, w, h, u, phone, angle, over } = it;
  const how = HOW[role];
  const { ground } = how;
  const light = image && lightOf(image, it);
  const sharp = sharpOf(it);
  canvas.width = Math.round(w * sharp);
  canvas.height = Math.round(h * sharp);
  const c = canvas.getContext('2d');
  if (!c) return;
  c.scale(sharp, sharp);

  let color: string | CanvasGradient = how.pale ? bone : line;
  if (ground) {
    // Where its lines close into the dark, they are the colour of the dark.
    color = c.createLinearGradient(0, h * 0.4, 0, h * 0.94);
    color.addColorStop(0, line);
    color.addColorStop(1, night);
  }
  /** The ground with no picture on it is not even: each line goes dark in its own time. */
  const bare = (y: number, n: number) =>
    rise(0, 1.02, y + 0.07 * wander(n * 0.31, 5) * (1 - y));
  hatch(c, w, h, {
    angle: how.angle ?? angle ?? 0,
    shuts: light !== null,
    pitch: phone
      ? Math.max(2.3, how.pitch * 0.5)
      : Math.max(how.pitch < 4 ? 3 : 4.6, how.pitch * u),
    color,
    step: phone ? 2.5 : 4,
    seed: 5,
    tone(x, y, n) {
      const a = x / w;
      const b = y / h;
      let t = 0;
      if (light) {
        const there = how.fade(over ? 1 - a : a, b, phone);
        const seen = how.pale ? light(x, y) : 1 - light(x, y);
        t = clamp(there * (how.foot?.(b) ?? 1) * (0.76 + 0.46 * seen));
      }
      if (!ground) return t;
      const dark = light ? ground(b) : bare(b, n);
      return t + dark - t * dark;
    },
  });
  if (!image || !light) return;

  // The same lines, printed in the colours of the photograph.
  c.globalCompositeOperation = 'source-in';
  c.imageSmoothingQuality = 'high';
  c.drawImage(image, ...cut(image, it), 0, 0, w, h);
  c.globalCompositeOperation = 'source-atop';
  const dusk = c.createLinearGradient(0, 0, 0, h);
  const dim = how.dim ?? 0;
  for (let i = 0; i <= 12; i++)
    dusk.addColorStop(
      i / 12,
      thin(night, dim + (1 - dim) * (ground?.(i / 12) ?? 0))
    );
  c.fillStyle = dusk;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'source-over';
}

/** Draws it. Where there is ground, that is drawn with no picture too, and when the picture does not come. */
export async function engrave(
  canvas: HTMLCanvasElement,
  it: Engraving,
  colours: GatheringColours,
  signal: AbortSignal
): Promise<void> {
  const ground = () => {
    if (HOW[it.role].ground && !signal.aborted)
      engraved(canvas, null, it, colours);
  };
  if (!it.src) {
    ground();
    return;
  }
  try {
    await withBitmap(fileFor(it.src, it.w * sharpOf(it)), signal, (image) =>
      engraved(canvas, image, it, colours)
    );
  } catch {
    // The page stands without it.
    ground();
  }
}
