/**
 * How much of each stage is said at once, and how the questions stand. PURE:
 * the server uses it too, so a wrong answer is in the first paint.
 */
import type { DocStage } from '$lib/portals/sales/document';
import { cap, plural } from '$lib/portals/sales/facts';
import { MANY } from './layout';
import { lowestOf } from './story';

/** One slab at a time: a phone, or anything taller than wide. The stylesheet has the same. */
export const NARROW = '(max-width: 899px), (max-aspect-ratio: 1/1)';

export interface ToldStage {
  /** One of many: its name and a few of its practices, at one stop. */
  brief: boolean;
  /** So many of its practices are there. */
  shown: number;
  /** What the button says that asks for the rest. Null when there is none. */
  more: string | null;
}
/** With more practices than this a stage shows a few. */
const FEW = 4;
export const SHOWN = 3;

/** open: the stages somebody has asked to see all of. */
export function tellStages(
  stages: readonly Pick<DocStage, 'practices' | 'about' | 'dawn'>[],
  open: ReadonlySet<number>
): ToldStage[] {
  const low = lowestOf(stages);
  return stages.map(({ practices, about }, i) => {
    const n = practices.length;
    if (open.has(i)) return { brief: false, shown: n, more: 'Show less' };
    const brief = stages.length > MANY && i !== low && i !== stages.length - 1;
    const shown = brief || n > FEW ? Math.min(n, SHOWN) : n;
    let more: string | null = null;
    if (n > shown) more = cap(plural(n - shown, 'more practice'));
    else if (brief && about) more = 'More about this stage';
    return { brief, shown, more };
  });
}

/** Long words are set smaller, so that they still stand on one wall: 0, 1 or 2. */
export function longOf(text: string, long: number, longer: number): 0 | 1 | 2 {
  if (text.length > longer) return 2;
  return text.length > long ? 1 : 0;
}

/** The window the questions stand in, and whether it is a phone's. */
export interface Screen {
  W: number;
  H: number;
  phone: boolean;
}
/** What the server takes it for. */
export const USUAL: Screen = { W: 1440, H: 900, phone: false };
/** How wide a letter is, in heights of itself: a little more than most are. */
const LETTER = 0.5;
/** The crack a shut question shows, in pixels. */
const CRACK = 14;

/**
 * How tall each question is, and its answer once it is open. As the stylesheet
 * sets them (`.faq`): a shut answer cannot be measured in every browser.
 */
function talls(
  faq: readonly Question[],
  { W, phone }: Screen
): { own: number; answer: number }[] {
  const em = phone ? 16 : Math.min(27.2, Math.max(17, 0.015 * W));
  const wide = phone ? 0.83 * W : Math.min(0.43 * W, 832);
  const lead = phone ? 1.5 : 1.6;
  const rows = (text: string, size: number, room: number) =>
    Math.ceil((text.length * LETTER * size) / room);
  return faq.map(({ q, a }) => ({
    own: (rows(q, 1.2 * em, wide) * 1.62 + 1.02 + 0.9) * em + CRACK,
    answer:
      (rows(a, em, phone ? wide : Math.min(0.76 * wide, 36 * em)) * lead +
        3.8) *
        em -
      CRACK,
  }));
}
interface Question {
  q: string;
  a: string;
}

/**
 * Questions in as many columns as they need, so that any one of them can be
 * open and still fit on the screen. Each is given by its place in the list.
 */
export function columnsOf(
  faq: readonly Question[],
  screen: Screen
): number[][] {
  // Under them stand the last links; over the first of them, what they are.
  const room = 0.7 * screen.H;
  const out: number[][] = [];
  let tall = screen.phone ? 48 : 0.05 * screen.W;
  let open = 0;
  talls(faq, screen).forEach(({ own, answer }, i) => {
    if (!out.length || tall + own + Math.max(open, answer) > room) {
      if (out.length) tall = 0;
      out.push([]);
      open = 0;
    }
    out[out.length - 1].push(i);
    tall += own;
    open = Math.max(open, answer);
  });
  return out;
}
/** How much taller a column gets when its longest answer is open instead of the one that is. */
export function growsBy(
  faq: readonly Question[],
  column: readonly number[],
  now: number | undefined,
  screen: Screen
): number {
  const all = talls(faq, screen);
  const most = Math.max(...column.map((i) => all[i].answer));
  return Math.max(0, most - (now === undefined ? 0 : all[now].answer));
}

const hash = (n: number, k: number): number => {
  const s = Math.sin((n + k * 17.3) * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
const roll = (x: number, k: number): number => {
  const i = Math.floor(x);
  const t = x - i;
  const a = hash(i, k);
  return a + (hash(i + 1, k) - a) * t * t * (3 - 2 * t);
};
/** Points along each of the two edges. */
const POINTS = 56;
/**
 * The two worn edges a question opens between, as a `clip-path`. Shut, they
 * nearly touch. They come from beyond the left of the screen, and meet at the
 * right.
 */
export function riftOf(seed: number): string {
  const side = (low: 0 | 1) =>
    Array.from({ length: POINTS + 1 }, (_, i) => {
      const t = i / POINTS;
      const near = Math.min(1, (1 - t) / (low ? 0.55 : 0.3));
      const k =
        near *
        near *
        (3 - 2 * near) *
        (0.8 +
          0.12 * roll(t * 6, seed + low) +
          0.08 * roll(t * 15, seed + low + 3));
      const px =
        (0.8 +
          2.4 * roll(t * 5, seed + low) +
          0.5 * roll(t * 13, seed + low + 5)) *
        k;
      const y = low ? 60 + 40 * k : 60 - 60 * k;
      return `${(t * 100).toFixed(1)}% calc(${y.toFixed(1)}% ${low ? '-' : '+'} ${px.toFixed(1)}px)`;
    });
  return `polygon(${[...side(0), ...side(1).reverse()].join(',')})`;
}
