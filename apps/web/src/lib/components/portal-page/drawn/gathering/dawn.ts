/**
 * The turn. You stand still, and it gets light. The dark was only ever the
 * room between the lines.
 *
 * The one line hangs across the dark, the same curve as in the opening, seen
 * from the other side. Pale lines grow heavier from the ground up until they
 * close, and then it is day, and what is left is the ink: one line for each
 * practice, hanging as they did at the beginning. Then their weight takes them
 * down, from plumb to level, into the one line, and it goes back the way it
 * came, carrying them all.
 */
import type { GatheringColours } from './colours';
import {
  clamp,
  drawn,
  ease,
  hang,
  hatch,
  heightAt,
  ink,
  mix,
  type Point,
  points,
  through,
} from './lines';
import type { Sheet } from './place';

const WIDE: readonly Point[] = [
  [1500, 70],
  [1444, 262],
  [1296, 486],
  [1050, 660],
  [744, 750],
  [420, 780],
  [120, 762],
  [-60, 722],
];
const PHONE: readonly Point[] = [
  [414, 118],
  [397, 320],
  [362, 506],
  [288, 640],
  [180, 712],
  [72, 720],
  [-26, 694],
];

export interface DawnOf {
  sheet: Sheet;
  /** The return's own section: it is told how light it is (`data-sky`), and its words come with the light. */
  el: HTMLElement;
  canvas: HTMLCanvasElement;
  colours: GatheringColours;
  /** The paper of the page below: the same tile, `paperAt` pixels into it, so there is no seam between them. */
  paper: () => HTMLCanvasElement | null;
  paperAt: number;
  /** One number for each line that hangs in the light, and how many of all those minutes are still to come. */
  minutes: readonly number[];
  last: number;
  minute: number;
  weight: (minutes: number) => number;
  lying: number;
}

/** Draws it for how far the light has come, 0 to 1. Asked again for the same, it does nothing. */
export type Dawn = (come: number) => void;

export function makeDawn(of: DawnOf): Dawn | null {
  const { sheet, el, canvas, colours: T, minutes, weight } = of;
  const { W, phone, u } = sheet;
  const h = canvas.offsetHeight;
  const c = canvas.getContext('2d');
  if (!c || !h) return null;
  const sharp = Math.min(1.5, devicePixelRatio || 1);
  canvas.width = Math.round(W * sharp);
  canvas.height = Math.round(h * sharp);
  const all = minutes.reduce((a, b) => a + b, 0);
  const before = weight(all - of.last);
  const n = minutes.length;

  const kx = W / (phone ? 390 : 1440);
  // The curve is set from the foot of the screen, whatever its height.
  const foot = (y: number) => h - ((phone ? 844 : 900) - y) * u;
  const lying = drawn(
    through((phone ? PHONE : WIDE).map(([x, y]): Point => [x * kx, foot(y)])),
    260,
    (phone ? 2 : 5) * u
  );
  const count = points(lying);
  let x = 0;
  const hung = minutes.map((min) => {
    const wide = (min / all) * W;
    const at = x + wide / 2;
    x += wide;
    return {
      min,
      at,
      wide: clamp(
        min * of.minute * (phone ? 0.52 : 0.8),
        (phone ? 1.3 : 2) * u,
        (phone ? 8 : 13) * u
      ),
      ground: heightAt(lying, at) ?? h * 0.8,
    };
  });
  const pitch = W / Math.round(W / (phone ? 4.6 : 8.8));
  const far = Math.hypot(W, h) * 1.15;

  let sheetOf: CanvasPattern | null = null;
  const day = (): CanvasPattern | string => {
    const paper = of.paper();
    if (paper && !sheetOf) {
      sheetOf = c.createPattern(paper, 'repeat');
      sheetOf?.setTransform(
        new DOMMatrix([1, 0, 0, 1, 0, -(of.paperAt % paper.height)])
      );
    }
    return sheetOf ?? T.paper;
  };
  const fill = (path: string, colour: string | CanvasGradient) => {
    c.fillStyle = colour;
    c.fill(new Path2D(path));
  };

  let was = -1;
  return (come) => {
    if (come === was) return;
    was = come;
    const light = clamp(come / 0.58);
    const fall = (come - 0.6) / 0.22;
    const red = ease((come - 0.82) / 0.18);
    el.dataset.sky = come < 0.16 ? 'dark' : come < 0.82 ? 'dim' : 'full';
    c.setTransform(sharp, 0, 0, sharp, 0, 0);
    c.clearRect(0, 0, W, h);
    const tone = (px: number, py: number) =>
      ease(
        (light * 2.3 - 0.12 - (1 - py / h + 0.22 * (px / W - 0.62) ** 2)) / 1.12
      );
    if (light >= 1) {
      c.fillStyle = day();
      c.fillRect(0, 0, W, h);
    } else
      hatch(c, W, h, {
        angle: Math.PI / 2,
        pitch,
        seed: 9,
        step: 13,
        color: T.paper,
        tone,
      });

    // They were the dark. In the light they are printed like everything else.
    const print = T.dawning(ease((come - 0.3) / 0.36));
    const lain = hung.map((own, i) => {
      const t = clamp((fall - 0.42 * (i / n)) / 0.58);
      if (t >= 1) return 1;
      const lean = (Math.PI / 2) * (1 + 0.86 * t * t);
      // It leans, and as it comes down it takes the curve of the line it falls into.
      const end: Point = [
        own.at + far * Math.cos(lean) + (i % 2 ? 7 : -7) * u * (1 - t),
        own.ground - far * Math.sin(lean),
      ];
      const Q = hang(
        [own.at, own.ground],
        end,
        far * 0.045 * Math.sin(2 * (Math.PI - lean)),
        16
      );
      const k = ease(t) ** 2;
      const last = points(Q) - 1;
      const from = (1 - (own.at + 26) / (W + 86)) * (count - 1);
      for (let q = 0; k > 0.001 && q <= last; q++) {
        const f = Math.min(count - 1.001, mix(from, count - 1, q / last));
        const b = Math.floor(f);
        const to: Point = q
          ? [
              mix(lying[b * 2], lying[b * 2 + 2], f - b),
              mix(lying[b * 2 + 1], lying[b * 2 + 3], f - b),
            ]
          : [own.at, own.ground];
        Q[q * 2] = mix(Q[q * 2], to[0], k);
        Q[q * 2 + 1] = mix(Q[q * 2 + 1], to[1], k);
      }
      fill(ink(drawn(Q, 500 + i, 6 * u * (1 - k)), own.wide, 520 + i), print);
      if (t < 0.2) {
        const below = hang(
          [own.at, own.ground],
          [own.at, mix(h + 20, own.ground + 4, t * 5)],
          0
        );
        fill(ink(drawn(below, 560 + i, 4 * u), own.wide, 540 + i), print);
      }
      return 0;
    });

    // Bone on the dark, ink on the light: where the light has reached it, the one runs out and the other begins.
    // Where nothing hangs it has nothing to wait for: it only grows heavier on its way.
    const got = (j: number) =>
      all
        ? hung.reduce(
            (sum, own, i) =>
              sum +
              own.min * lain[i] * ease((own.at - lying[j * 2]) / (90 * u)),
            0
          ) / all
        : clamp(1 - lying[j * 2] / W);
    const wide = (j: number) => mix(before, of.lying, got(j));
    const lit = (j: number) => tone(lying[j * 2], lying[j * 2 + 1]);
    if (light < 1)
      fill(
        ink(
          lying,
          (_, __, j) => wide(j) * (1 - ease((lit(j) - 0.2) / 0.3)),
          261
        ),
        T.warm
      );
    if (light <= 0.1) return;
    let colour: string | CanvasGradient = T.you;
    if (red > 0) {
      colour = c.createLinearGradient(W * 0.96, 0, W * 0.1, 0);
      colour.addColorStop(0, T.drying(ease(red * 2 - 1)));
      colour.addColorStop(1, T.drying(ease(red * 1.6)));
    }
    fill(
      ink(lying, (_, __, j) => wide(j) * ease((lit(j) - 0.45) / 0.3), 261),
      colour
    );
  };
}
