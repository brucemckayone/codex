/**
 * Puts a scene on the page: its shapes into the two drawings, its photographs
 * between them, and the words that wait for a line cut to the room they have.
 * What has not changed is not touched.
 */

import type { GatheringColours } from './colours';
import { type Engraving, engrave } from './engrave';
import { acrossAt, heightAt, type Point, tenth } from './lines';
import type { Sheet } from './place';
import type { Box, Fade, Held, Pic, Scene, Shape } from './scene';

const SVG = 'http://www.w3.org/2000/svg';

/** The page's own drawing, in the order it lies: the ground, the photographs, the lines. */
export interface Art {
  planes: SVGSVGElement;
  pics: HTMLElement;
  held: SVGSVGElement;
}
export interface PaintOf {
  art: Art;
  colours: GatheringColours;
  signal: AbortSignal;
  /** Where an element is on the page. */
  boxOf: (el: HTMLElement) => Box;
}

interface OnPage {
  path: SVGPathElement;
  fade?: SVGLinearGradientElement;
  shape?: Shape;
  d: string;
  fill: string;
}
interface PicHere {
  el: HTMLElement;
  canvas: HTMLCanvasElement;
  pic?: Pic;
}

/** All it needs to be drawn, as one word: the same word, and it is not drawn again. */
const named = (it: Engraving) =>
  [
    it.src,
    it.role,
    Math.round(it.w),
    Math.round(it.h),
    it.angle,
    it.over,
  ].join();
const make = <K extends keyof SVGElementTagNameMap>(
  tag: K,
  to: Element | null
) => {
  const el = document.createElementNS(SVG, tag);
  to?.appendChild(el);
  return el;
};

export function makePainter({ art, colours, signal, boxOf }: PaintOf) {
  let sheet: Sheet | null = null;
  const shapes = new Map<string, OnPage>();
  const pics = new Map<string, PicHere>();
  const cuts = new Map<HTMLElement, string>();
  const drawn = new WeakMap<HTMLCanvasElement, string>();

  /* ── The photographs ── */
  /** Those still to be drawn. The ones on the screen first, then the nearest, a little at a time, so nothing ever waits for a picture. */
  const waiting = new Map<HTMLCanvasElement, Engraving>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  signal.addEventListener('abort', () => clearTimeout(timer));

  const farFrom = (canvas: HTMLCanvasElement): number => {
    const { top, bottom } = canvas.getBoundingClientRect();
    return Math.max(0, top - innerHeight, -bottom);
  };
  function drawOne(canvas: HTMLCanvasElement, it: Engraving): void {
    waiting.delete(canvas);
    drawn.set(canvas, named(it));
    void engrave(canvas, it, colours, signal);
  }
  function drawNext(): void {
    timer = undefined;
    let best: HTMLCanvasElement | null = null;
    let least = Infinity;
    for (const canvas of [...waiting.keys()]) {
      if (!canvas.isConnected) {
        waiting.delete(canvas);
        continue;
      }
      const far = farFrom(canvas);
      if (far < least) {
        least = far;
        best = canvas;
      }
    }
    const it = best && waiting.get(best);
    if (!best || !it) return;
    drawOne(best, it);
    if (waiting.size) timer = setTimeout(drawNext, least ? 90 : 16);
  }
  /** Draws a photograph in its place, soon. */
  function picture(
    canvas: HTMLCanvasElement,
    it: Omit<Engraving, 'u' | 'phone'>
  ): void {
    if (!sheet || !it.w || !it.h) return;
    const whole = { ...it, u: sheet.u, phone: sheet.phone };
    if (drawn.get(canvas) === named(whole)) {
      waiting.delete(canvas);
      return;
    }
    waiting.set(canvas, whole);
    timer ??= setTimeout(drawNext, 16);
  }
  /** Those that can be seen now, at once: the reader has jumped to them. */
  function near(): void {
    for (const [canvas, it] of [...waiting])
      if (canvas.isConnected && farFrom(canvas) < innerHeight * 0.3)
        drawOne(canvas, it);
  }

  function paintPic(pic: Pic): void {
    let it = pics.get(pic.key);
    if (it?.pic === pic) return;
    if (!it) {
      const el = document.createElement('div');
      el.className = 'pic';
      const canvas = document.createElement('canvas');
      el.appendChild(canvas);
      art.pics.appendChild(el);
      it = { el, canvas };
      pics.set(pic.key, it);
    }
    it.pic = pic;
    const [x, y, w, h] = pic.lies;
    Object.assign(it.el.style, {
      left: `${tenth(x)}px`,
      top: `${tenth(y)}px`,
      width: `${tenth(w)}px`,
      height: `${tenth(h)}px`,
      clipPath: polygon(pic.corners.map(([px, py]) => [px - x, py - y])),
    });
    const { src, role, angle, over } = pic;
    picture(it.canvas, { src, role, w, h, angle, over });
  }

  /* ── The ground and the lines ── */
  function paintShape(shape: Shape): void {
    const svg = art[shape.on];
    let it = shapes.get(shape.key);
    if (it?.shape === shape) return;
    if (!it) {
      it = { path: make('path', svg.querySelector('g')), d: '', fill: '' };
      shapes.set(shape.key, it);
    }
    it.shape = shape;
    if (shape.within)
      it.path.setAttribute('clip-path', `url(#${shape.within})`);
    if (it.d !== shape.d) {
      it.d = shape.d;
      it.path.setAttribute('d', shape.d);
    }
    const fill =
      typeof shape.fill === 'string' ? shape.fill : JSON.stringify(shape.fill);
    if (it.fill === fill) return;
    it.fill = fill;
    if (typeof shape.fill === 'string') {
      it.path.setAttribute('fill', shape.fill);
      return;
    }
    it.fade ??= make('linearGradient', svg.querySelector('defs'));
    it.fade.id = `gathering-${shape.key.replaceAll('.', '-')}`;
    setFade(it.fade, shape.fill);
    it.path.setAttribute('fill', `url(#${it.fade.id})`);
  }
  function setFade(el: SVGLinearGradientElement, fade: Fade): void {
    el.setAttribute('gradientUnits', 'userSpaceOnUse');
    for (const side of ['x1', 'y1', 'x2', 'y2'] as const)
      el.setAttribute(side, String(tenth(fade[side])));
    el.replaceChildren(
      ...fade.stops.map(([at, colour]) => {
        const stop = document.createElementNS(SVG, 'stop');
        stop.setAttribute('offset', String(at));
        stop.setAttribute('stop-color', colour);
        return stop;
      })
    );
  }

  /* ── The words that wait ── */
  /** Words are only where the lines have made room for them. Once a line is clear of a block, the block is whole. */
  function cutOf({ el, over, left, pad }: Held): string {
    const b = boxOf(el);
    const steps = 12;
    const edge: Point[] = [];
    let whole = true;
    for (let i = 0; i <= steps; i++) {
      if (over) {
        const x = b.r - (b.w * i) / steps;
        const y = (heightAt(over, x) ?? 1e6) - pad;
        if (y < b.b) whole = false;
        edge.push([x - b.l, Math.min(b.h + 30, y - b.t)]);
      } else if (left) {
        const y = b.b - (b.h * i) / steps;
        const x = (acrossAt(left, y) ?? 1e6) - pad;
        if (x < b.r) whole = false;
        edge.push([Math.min(b.w + 30, x - b.l), y - b.t]);
      }
    }
    if (whole) return '';
    const start: Point[] = over
      ? [
          [-1, -30],
          [b.w, -30],
        ]
      : [
          [Math.min(edge[edge.length - 1][0], -30), 0],
          [Math.min(edge[0][0], -30), b.h],
        ];
    return polygon([...start, ...edge]);
  }

  return {
    picture,
    near,
    paint({ shapes: next, pics: seen, held }: Scene): void {
      for (const shape of next) paintShape(shape);
      const keys = new Set(next.map((shape) => shape.key));
      for (const [key, it] of shapes)
        if (!keys.has(key)) {
          it.path.remove();
          it.fade?.remove();
          shapes.delete(key);
        }
      for (const pic of seen) paintPic(pic);
      const here = new Set(seen.map((pic) => pic.key));
      for (const [key, it] of pics)
        if (!here.has(key)) {
          it.el.remove();
          pics.delete(key);
        }
      for (const one of held) {
        const cut = cutOf(one);
        if (cuts.get(one.el) === cut) continue;
        cuts.set(one.el, cut);
        one.el.style.clipPath = cut;
      }
    },
    /** The page has been read again: every element may stand somewhere else, or do something else now. */
    forget(next: Sheet, tall: number): void {
      sheet = next;
      for (const el of cuts.keys()) el.style.clipPath = '';
      cuts.clear();
      for (const svg of [art.planes, art.held]) {
        svg.setAttribute('viewBox', `0 0 ${next.W} ${tall}`);
        svg.style.height = `${tall}px`;
      }
    },
    release(): void {
      clearTimeout(timer);
      waiting.clear();
      for (const it of shapes.values()) {
        it.path.remove();
        it.fade?.remove();
      }
      for (const it of pics.values()) it.el.remove();
      for (const el of cuts.keys()) el.style.clipPath = '';
      shapes.clear();
      pics.clear();
      cuts.clear();
    },
  };
}
export type Painter = ReturnType<typeof makePainter>;

const polygon = (corners: readonly Point[]): string =>
  `polygon(${corners.map(([x, y]) => `${tenth(x)}px ${tenth(y)}px`).join(',')})`;
