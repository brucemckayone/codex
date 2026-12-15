/**
 * A world's colours (Codex-4mxee.10.1; prototype H `kit/portalworld.js`
 * coverColours, byWarmth, tame; `kit/portalpage.js` paintColours).
 *
 * Three LIGHTS, read from the portal's cover (or the brand's own three colours
 * when it has none), and a GROUND, the surface the world stands on. Nothing
 * here names a colour: every light comes from the cover or the brand's tokens,
 * and is tamed to a ceiling of brightness so the words over the world keep
 * their contrast.
 *
 * Everything but `coverLights` and `cssColour` is PURE.
 */
import type { PortalWorldId } from './world-model';

/** sRGB, each channel 0 to 1. */
export type Rgb = readonly [number, number, number];
/** The world's three lights, then its ground: what the shader is handed. */
export type WorldPalette = readonly [Rgb, Rgb, Rgb, Rgb];

const lin = (v: number) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const enc = (v: number) =>
  v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;

/** Relative luminance, as WCAG measures it. */
export function luminance(c: Rgb): number {
  return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
}

/** A colour held under a ceiling of relative luminance, its hue kept. */
export function tame(c: Rgb, ceiling: number): Rgb {
  const L = luminance(c);
  if (L <= ceiling) return c;
  const k = ceiling / L;
  return [enc(lin(c[0]) * k), enc(lin(c[1]) * k), enc(lin(c[2]) * k)];
}

/** A bin's mean is duller than the colours in it: lift it back toward them. */
export function vivid(c: Rgb): Rgb {
  const mx = Math.max(...c);
  const mn = Math.min(...c);
  if (mx <= 0) return c;
  const s = Math.max((mx - mn) / mx, 0.62);
  const v = Math.max(mx, 0.82);
  const one = (x: number) =>
    v * (1 - s + s * (mx === mn ? 0 : (x - mn) / (mx - mn)));
  return [one(c[0]), one(c[1]), one(c[2])];
}

function hueOf(c: Rgb): number {
  const mx = Math.max(...c);
  const mn = Math.min(...c);
  if (mx === mn) return 0;
  const d = mx - mn;
  const h =
    mx === c[0]
      ? (c[1] - c[2]) / d
      : mx === c[1]
        ? 2 + (c[2] - c[0]) / d
        : 4 + (c[0] - c[1]) / d;
  return (h * 60 + 360) % 360;
}

const fromAmber = (c: Rgb) => {
  const x = Math.abs(hueOf(c) - 30) % 360;
  return Math.min(x, 360 - x);
};

/**
 * In a world each light has a part, by warmth: the warmest (nearest an amber)
 * is the dawn, the shaft and the moon's glow; the coolest is the deep water
 * and the night sky; the third the smoke and the folds of light. Returns
 * [mid, cool, warm]. Mist keeps the cover's own order.
 */
export function byWarmth(lights: readonly Rgb[]): Rgb[] {
  const sorted = [...lights].sort((a, b) => fromAmber(a) - fromAmber(b));
  return [sorted[1], sorted[2], sorted[0]];
}

/**
 * The three lights of a picture's pixels (RGBA, as `getImageData` gives):
 * colours binned by hue in twelve, a vivid pixel counting far more than a
 * dull one, so the swirl and the gold, not the skin and the shadows, are what
 * the light is made of; the three strongest bins that are not neighbours.
 * Fewer than three repeat the last; none gives the fallback.
 */
export function lightsOfPixels(data: ArrayLike<number>, fallback: Rgb): Rgb[] {
  const bins = Array.from({ length: 12 }, (_, k) => ({
    k,
    w: 0,
    r: 0,
    g: 0,
    b: 0,
  }));
  for (let i = 0; i + 2 < data.length; i += 4) {
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const sat = mx ? (mx - mn) / mx : 0;
    const w = (sat * sat * mx) ** 2 + 0.0005;
    const bin = bins[Math.floor(hueOf([r, g, b]) / 30) % 12];
    bin.w += w;
    bin.r += r * w;
    bin.g += g * w;
    bin.b += b * w;
  }
  const picked: (typeof bins)[number][] = [];
  for (const bin of bins.filter((x) => x.w > 0.002).sort((a, b) => b.w - a.w)) {
    if (
      picked.every(
        (y) => Math.min(Math.abs(y.k - bin.k), 12 - Math.abs(y.k - bin.k)) > 1
      )
    ) {
      picked.push(bin);
    }
    if (picked.length === 3) break;
  }
  const top: Rgb[] = picked.map((x) =>
    vivid([x.r / x.w, x.g / x.w, x.b / x.w])
  );
  while (top.length < 3) top.push(top[top.length - 1] ?? fallback);
  return top;
}

/** How a palette is made: its lights, which world, and the ground it is on. */
export interface PaletteInput {
  lights: readonly Rgb[];
  world: PortalWorldId;
  /** A dark ground: the lights are tamed; a light one: they are pale washes. */
  dark: boolean;
  ground: Rgb;
}

/** Over a dark ground the lights are held under this relative luminance. */
export const LIGHT_CEILING = 0.3;

/**
 * The shader's palette (H `paintColours`). Over a dark ground the lights are
 * held under 0.3 relative luminance and the ground takes a breath of the
 * first light; over a light ground the lights are pale washes of it and the
 * ground is the surface's own.
 */
export function worldPalette({
  lights,
  world,
  dark,
  ground,
}: PaletteInput): WorldPalette {
  const ordered = world === 'mist' ? [...lights] : byWarmth(lights);
  const [a, b, c] = ordered.map(
    (light): Rgb =>
      dark
        ? tame(light, LIGHT_CEILING)
        : [
            ground[0] * 0.55 + light[0] * 0.45,
            ground[1] * 0.55 + light[1] * 0.45,
            ground[2] * 0.55 + light[2] * 0.45,
          ]
  );
  const bg: Rgb = dark
    ? [
        ground[0] * 0.8 + ordered[0][0] * 0.06,
        ground[1] * 0.8 + ordered[0][1] * 0.06,
        ground[2] * 0.8 + ordered[0][2] * 0.06,
      ]
    : ground;
  return [a, b, c, bg];
}

/** A colour as CSS, for a custom property (`--pf-world`). */
export function rgbCss(c: Rgb): string {
  return `rgb(${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(' ')})`;
}

let dot: CanvasRenderingContext2D | null = null;

/**
 * Any CSS colour as the screen shows it (sRGB), whatever space it was written
 * in (a token's oklch, a `color-mix`); null when it is see-through or the
 * browser cannot say. A computed `color` would hand back `oklch(…)` text, so
 * the colour is painted on one pixel and read.
 */
export function cssColour(css: string): Rgb | null {
  if (typeof document === 'undefined') return null;
  if (!dot) {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    dot = canvas.getContext('2d', { willReadFrequently: true });
  }
  if (!dot) return null;
  dot.clearRect(0, 0, 1, 1);
  dot.fillStyle = '#000';
  dot.fillStyle = css;
  dot.fillRect(0, 0, 1, 1);
  const d = dot.getImageData(0, 0, 1, 1).data;
  return d[3] < 255 ? null : [d[0] / 255, d[1] / 255, d[2] / 255];
}

/**
 * A custom property's colour where `el` sits: a token (`--color-brand-primary`)
 * resolved in that scope, painted and read; null when it is not a colour.
 */
export function tokenColour(el: Element, property: string): Rgb | null {
  const value = getComputedStyle(el).getPropertyValue(property).trim();
  return value ? cssColour(value) : null;
}

/** The brand's own three colours where `el` sits: a cover-less portal's lights. */
export function brandLights(el: Element): Rgb[] {
  const grey: Rgb = [0.5, 0.5, 0.5];
  const primary = tokenColour(el, '--color-brand-primary') ?? grey;
  return [
    primary,
    tokenColour(el, '--color-brand-secondary') ?? primary,
    tokenColour(el, '--color-brand-accent') ?? primary,
  ];
}

const covers = new Map<string, Promise<Rgb[]>>();

/** How small the cover is read: enough for its colours, never its detail. */
const COVER_SAMPLE = 36;

/**
 * A cover's three lights, read once per picture and kept. Rejects when the
 * picture will not load or cannot be read (a CDN without CORS); the caller
 * falls back to the brand's lights. A rejection is not kept, so a later card
 * tries again.
 */
export function coverLights(src: string): Promise<Rgb[]> {
  const known = covers.get(src);
  if (known) return known;
  const job = (async () => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.src = src;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = COVER_SAMPLE;
    canvas.height = COVER_SAMPLE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('no 2d context');
    ctx.drawImage(image, 0, 0, COVER_SAMPLE, COVER_SAMPLE);
    return lightsOfPixels(
      ctx.getImageData(0, 0, COVER_SAMPLE, COVER_SAMPLE).data,
      [0.5, 0.5, 0.5]
    );
  })();
  covers.set(src, job);
  job.catch(() => covers.delete(src));
  return job;
}
