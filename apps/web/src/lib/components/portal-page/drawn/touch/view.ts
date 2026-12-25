/**
 * What the page asks of whatever paints it. `inside.ts` paints with WebGL,
 * `plain.ts` with a flat canvas where there is none; the page does not know
 * which it is talking to.
 */
import type { Rgb } from './colours';
import type { Box, Opening } from './shape';

/** left, top, width, height. */
export type Rect = readonly [number, number, number, number];
/** Which part of a picture to stand in front of: across, down, and how much larger than the view it is. */
export type Crop = readonly [number, number, number];
export type Four = readonly [number, number, number, number];

export interface Picture {
  ready: boolean;
  /** Its width against its height. */
  shape: number;
  /** When it arrived, so it can come slowly. */
  since: number;
}

/** An opening's stone, which is drawn in pieces and kept. */
export interface Stone extends Opening {
  /** What its pieces are kept under, and the heights its stone lies between. */
  id: string;
  bands: readonly (readonly [number, number])[];
  /** How soft its corners are, and how far a level one strays from level. */
  round?: number;
  bow?: number;
}

/** An opening as it stands in one frame. */
export interface Shown extends Stone {
  /** Worked out as it is shown, not drawn in pieces. */
  live?: boolean;
  /** A practice's thin line of light. */
  line?: boolean;
  /** How light it is behind it; how much light lies on the ground in front. */
  light: number;
  ground?: number;
  /** How much haze and mist, how far the dawn has come, how far the day has. */
  haze: number;
  veil?: number;
  dawn?: number;
  day?: number;
  /** The tree: where its foot is, how tall it is, how much of it is there. */
  tree: Four;
  /** The others and the grass (`u_air` in the shader). */
  air: Four;
  /** The others stand to the right of this. */
  free?: number;
  /** Behind it is only light. */
  only?: boolean;
  /** How far an upright one has still to come in; how deep the upper lip looks. */
  dx?: number;
  stretch?: number;
  /** A creator's picture, where it lies, and how much of it is there. */
  pic?: Picture | null;
  lies?: Rect;
  much?: number;
  /** How much lighter it is than it was taken. */
  lifted?: number;
  /** Where it comes out of the mist, how wide its edges of mist are (and how much still lies on it), and where its left side is further in. */
  see?: Four;
  soft?: readonly [number, number, number];
  past?: readonly [number, number];
}

export interface Frame {
  open: readonly Shown[];
  time: number;
  /** Where on the page the canvas begins. */
  y: number;
  /** The wall's colour at the top and at the bottom of the canvas. */
  wall: readonly [Rgb, Rgb];
}

export interface TouchView {
  size(width: number, height: number, sharp: number): void;
  /** The page has changed: everything has to be drawn again. */
  forget(): void;
  /** The page's own tree, the others and the leaves. */
  grow(tell: () => void): Promise<void>;
  /** A picture by its address; `tell` runs when it has arrived. One that does not arrive is as if there were none. */
  get(url: string, tell: () => void): Picture;
  /** Where a picture lies so that it fills this view. */
  lie(
    picture: Picture,
    view: Box,
    crop?: Crop
  ): [number, number, number, number];
  /** The sides of the first opening down the page, and how far each has moved. */
  course(data: Float32Array, top: number, tall: number, deep: number): void;
  shift(data: Float32Array): void;
  /** Draws what will be wanted soon, at most this many pieces. Says how many. */
  ahead(list: readonly Stone[], y0: number, y1: number, most: number): number;
  /** Says how many pieces had to be drawn for it. */
  draw(frame: Frame): number;
  /** The same stone for the wall itself, as a CSS background; '' for none. */
  face(): Promise<string>;
  destroy(): void;
}

/** How many heights the first opening's sides are given at. */
export const STEPS = 2000;
export const MIDDLE: Crop = [0.5, 0.5, 1.1];

export function lie(
  picture: Picture,
  view: Box,
  [fx, fy, z]: Crop = MIDDLE
): [number, number, number, number] {
  const w = view.r - view.l;
  const h = view.b - view.t;
  const ph = Math.max(h * z, (w * 1.03) / picture.shape);
  const pw = ph * picture.shape;
  const keep = (at: number, share: number) =>
    share >= 1 ? 0.5 : Math.min(1 - share / 2, Math.max(share / 2, at));
  return [
    (view.l + view.r) / 2 - keep(fx, w / pw) * pw,
    (view.t + view.b) / 2 - keep(fy, h / ph) * ph,
    pw,
    ph,
  ];
}

/** The page's own tree and what stands round it, grown from numbers alone (no photograph). */
export const ART = {
  tree: new URL('./art/tree.webp', import.meta.url).href,
  others: new URL('./art/others.webp', import.meta.url).href,
  ground: new URL('./art/ground.webp', import.meta.url).href,
} as const;

export async function bitmapOf(
  url: string,
  options?: ImageBitmapOptions
): Promise<ImageBitmap> {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${answer.status} for ${url}`);
  const data = await answer.blob();
  return options ? createImageBitmap(data, options) : createImageBitmap(data);
}
