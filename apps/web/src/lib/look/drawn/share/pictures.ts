/**
 * The drawer's own small pictures, by the same pen as the look's icons
 * (`../draw/icons`), and apart from them: only the drawer has them.
 */
import {
  arc,
  flat,
  type PenOptions,
  type Point,
  stroke,
  thru,
} from '../draw/pen';

const pen = (points: readonly Point[], options?: PenOptions) =>
  stroke(points, { w: 1.75, swell: 0.28, taper: 0.08, every: 7, ...options });
const dot = (x: number, y: number, r: number, seed: number) =>
  `M${arc(x, y, r, 0, 1, { seed, wobble: 0.07, n: 16 })
    .map((at) => at.map((v) => v.toFixed(1)).join(' '))
    .join('L')}Z`;

export const PICTURES = {
  whatsapp: [
    pen(arc(12.4, 11.6, 8.5, 0.655, 1.575, { seed: 3, n: 90 }), { seed: 3 }),
    pen(
      flat(
        [
          [8.3, 19],
          [3.7, 20.5],
          [5.2, 16.1],
        ],
        4
      ),
      { seed: 5 }
    ),
    pen(
      thru(
        [
          [9.3, 7.9],
          [9, 10],
          [10.7, 13],
          [13.6, 15],
          [15.8, 14.9],
        ],
        5
      ),
      { seed: 2, w: 2.5, swell: 0.5 }
    ),
  ].join(''),
  messages: [
    pen(
      flat(
        [
          [8.2, 17.4],
          [4.2, 20.4],
          [4.5, 16.4],
          [3, 13.6],
          [3.1, 7.4],
          [5.6, 4.7],
          [18.4, 4.6],
          [21, 7.3],
          [20.9, 14.7],
          [18.3, 17.3],
          [8.2, 17.4],
        ],
        5
      ),
      { seed: 3 }
    ),
    ...[8, 12, 16].map((x, i) => dot(x, 11.1, 1.15, i + 2)),
  ].join(''),
  email: [
    pen(
      flat(
        [
          [3, 5.6],
          [21, 5.4],
          [20.9, 18.6],
          [3.1, 18.7],
          [3, 5.6],
        ],
        5
      ),
      { seed: 2 }
    ),
    pen(
      thru(
        [
          [3.6, 6.6],
          [8, 10.4],
          [12, 13.3],
          [16, 10.3],
          [20.4, 6.4],
        ],
        5
      ),
      { seed: 6 }
    ),
  ].join(''),
  copy: [
    pen(arc(8, 15.8, 4.7, 0.3, 1.08, { seed: 3, n: 60 }), { seed: 3 }),
    pen(arc(16, 8.2, 4.7, 0.8, 1.58, { seed: 6, n: 60 }), { seed: 6 }),
    pen(
      flat(
        [
          [9.3, 14.8],
          [14.8, 9.2],
        ],
        5
      ),
      { seed: 4 }
    ),
  ].join(''),
  more: [5, 12, 19].map((x, i) => dot(x, 12, 1.75, i + 2)).join(''),
};
