/**
 * Where everything on the page is, worked out from where its words stand: the
 * mark under the name, the sun over the water, the lip of the fall, the pool,
 * the person. PURE: `measure.ts` reads the page, this only reckons. Every
 * share is the prototype's own (`front/elements/page.js`, `lay`).
 */
import type { Point } from './boxes';

/** The edges round some words, in page pixels. */
export interface Edges {
  l: number;
  t: number;
  r: number;
  b: number;
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What the page has, as it was measured. A part it does not have is null. */
export interface Measured {
  vw: number;
  vh: number;
  /** The whole page. */
  H: number;
  phone: boolean;
  name: Rect;
  /** Where the words of the first screen begin (a phone's come under the mark). */
  corner: number;
  /** Where the page warms, and where it comes up into the light. */
  burn: number;
  inn: number;
  /** The words high on the lake. */
  lake: Edges;
  /** The picture to try. */
  shot: Rect | null;
  figure: Rect;
  begin: Rect;
  /** The last words beside the river before the jungle. */
  river: Edges | null;
}

export interface Layout extends Measured {
  /** How large a line is drawn here. */
  k: number;
  /** The middle of the mark, and how wide it is. */
  mark: { x: number; y: number; w: number };
  sun: { x: number; y: number; R: number };
  /** The whole mark's width where it is the sun. */
  sunS: number;
  heat: Point;
  dawn: Point;
  /** The horizon, and the lip of the fall. */
  water: Point;
  lip: number;
  pool: number;
  /** Half the width of the fall. */
  gapW: number;
  land: [number, number, number, number];
  /** The person: how tall, and where the crown of the head is. */
  fig: { H: number; x: number; y: number };
}

export function layOut(m: Measured): Layout {
  const { vw, vh, phone, name, lake, figure } = m;
  const k = phone ? 0.66 : Math.min(1.15, Math.max(0.8, vw / 1440));
  const under = name.y + name.h;
  const room = (phone ? m.corner : vh) - under;
  const R = phone ? vw * 0.27 : Math.min(vh * 0.2, vw * 0.15);
  const horizon = lake.t - vh * (phone ? 0.2 : 0.26);
  const lip = lake.b + vh * (phone ? 0.78 : 0.86);
  const pool = lip + vh * (phone ? 0.72 : 0.86);
  const jungle = m.river ? m.river.b + vh * 0.12 : pool + vh * 0.6;
  return {
    ...m,
    k,
    mark: {
      x: vw * 0.5,
      y: under + room * (phone ? 0.46 : 0.48),
      w: Math.min(room * (phone ? 0.84 : 0.9), vw * (phone ? 0.8 : 0.42)),
    },
    sun: { x: vw * 0.5, y: horizon - R * 2.1, R },
    sunS: (R * 2) / 0.76,
    heat: [m.burn - vh * 0.34, m.burn + vh * (phone ? 0.78 : 0.9)],
    dawn: [m.inn - vh * 0.34, m.inn + vh * 0.4],
    water: [horizon, lip],
    lip,
    pool,
    gapW: phone ? vw * 0.2 : Math.min(vw * 0.092, 150 * k),
    land: [lip, jungle, figure.y - vh * (phone ? 0.1 : 0.16), 0],
    fig: { H: figure.h, x: figure.x + figure.w * 0.5, y: figure.y },
  };
}

/** What is drawn for itself, and when it is worked out. */
export type Scene = 'mark' | 'land' | 'river' | 'someone' | 'end';

/** How many screens off a part is made ready: enough for its worker, scrolling fast. */
const AHEAD = 2.5;

/** The parts that are near enough by now to be worked out, from the top of the screen. */
export function scenesNear(l: Layout, sy: number): Scene[] {
  const to = sy + l.vh * (1 + AHEAD);
  const from: [Scene, number][] = [
    ['mark', 0],
    ['land', l.water[0] - l.vh * 0.72],
    ['river', l.pool],
    ['someone', l.fig.y],
    ['end', l.fig.y + l.fig.H * 0.9],
  ];
  return from.filter(([, y]) => y <= to).map(([scene]) => scene);
}
