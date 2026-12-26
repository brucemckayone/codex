/**
 * The mark's one line: where the pen is when a recording has got so far, and
 * the line up to there.
 */
import { clamp } from '../../draw/pen';
import { TRACED } from './traced';

/** The square the line was traced in. */
export const SQUARE = 4096;
const LONG = 65535;
/** How much of that square is drawn into a picture of 100 by 100. */
const FILLS = 0.8;

export interface Pen {
  x: number;
  y: number;
  /** Half the line's width there. */
  half: number;
  /** How far along, 0 to 1. */
  along: number;
  /** The pen has just been put down here. */
  lifted: boolean;
}

export const LINE: readonly Pen[] = (() => {
  let [x, y, along] = [0, 0, 0];
  return TRACED.split(',').map((point) => {
    const lifted = point.startsWith('/');
    const [dx = 0, dy = 0, half = 0, on = 0] = point
      .slice(lifted ? 1 : 0)
      .split(' ')
      .map((n) => Number.parseInt(n, 36));
    x += dx;
    y += dy;
    along += on;
    return { x, y, half, along: along / LONG, lifted };
  });
})();

const inBox = (n: number) => ((n / SQUARE - 0.5) / FILLS + 0.5) * 100;

/** The last point the pen has passed, and how far it is to the next, 0 to 1. */
function passed(at: number): [number, number] {
  let a = 0;
  let b = LINE.length - 1;
  while (b - a > 1) {
    const middle = (a + b) >> 1;
    if ((LINE[middle] as Pen).along <= at) a = middle;
    else b = middle;
  }
  const [from, to] = [LINE[a] as Pen, LINE[b] as Pen];
  return [a, clamp((at - from.along) / (to.along - from.along || 1))];
}

/** Where the pen is, in a box of 100 by 100. */
export function pointAt(at: number): [number, number] {
  const [i, on] = passed(clamp(at));
  const from = LINE[i] as Pen;
  const to = LINE[i + 1] as Pen;
  // In the air it waits where it left off.
  const k = to.lifted ? 0 : on;
  return [
    inBox(from.x + (to.x - from.x) * k),
    inBox(from.y + (to.y - from.y) * k),
  ];
}

/** The line up to there, as the `d` of a path in a box of 100 by 100. */
export function pathTo(at = 1, step = 3): string {
  if (at <= 0) return '';
  const [end] = passed(clamp(at));
  const put = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  let d = '';
  for (let i = 0; i <= end; i++) {
    const { x, y, lifted } = LINE[i] as Pen;
    if (i === 0 || lifted) d += `M${put(inBox(x), inBox(y))}`;
    else if (i % step === 0 || LINE[i + 1]?.lifted || i === end) {
      d += `L${put(inBox(x), inBox(y))}`;
    }
  }
  return `${d}L${put(...pointAt(at))}`;
}
