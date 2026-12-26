/**
 * How the big words are set: as large as their place allows, broken where it
 * reads best. PURE: the server sends how wide the words are, and the
 * stylesheet does the rest, so a title is right before anything has run.
 */
import { plural, word } from '$lib/portals/sales/facts';
import { type Broken, evenLines, type Lines, wordsOf } from '../letters';

/** The height of a line, in its letters' own heights (`around.css` says the same). */
const LEADING = 1.02;
/** Each line more costs this much of the size it would win. */
const COST = 0.15;
const MOST = 6;

/** Where it stands: how wide and how tall it may be, in shares of the window, and the largest it is ever set. `around.css` has the same numbers. */
interface Place {
  wide: number;
  tall: number;
  high: number;
  largest: number;
}
/** Longer than this, a name has more of the height. */
const LONG = 34;
const TITLE: Place = { wide: 0.6, tall: 0.84, high: 0.36, largest: 176 };
const NAME: Place = { wide: 0.42, tall: 0.76, high: 0.22, largest: 140 };
/** The windows the breaks are chosen for: a line is broken once, and only its size follows the window. */
const WINDOWS = { wide: [1440, 900], tall: [390, 844] } as const;

export interface Big extends Lines {
  long: boolean;
}

export function bigOf(text: string, track: number, title = false): Big {
  const words = wordsOf(text);
  const long = words.join(' ').length > LONG;
  const place = title ? TITLE : NAME;
  const high = !title && long ? 0.3 : place.high;
  const set = (window: keyof typeof WINDOWS): Broken => {
    const [W, H] = WINDOWS[window];
    let best = { score: 0, ends: [words.length], em: 1 };
    for (let n = 1; n <= Math.min(MOST, words.length); n++) {
      const { ends, em } = evenLines(words, n, track);
      const size = Math.min(
        place.largest,
        (W * place[window]) / em,
        (H * high) / (n * LEADING)
      );
      const score = size * (1 - COST * (n - 1));
      if (score > best.score) best = { score, ends, em };
    }
    return { ends: best.ends, em: best.em };
  };
  return { words, long, wide: set('wide'), tall: set('tall') };
}

/** "All three stages". */
export function everyStage(n: number): string {
  if (n > 2) return `All ${plural(n, 'stage')}`;
  return n > 1 ? 'Both stages' : 'The whole portal';
}
/** "Show four more". */
export const showMore = (n: number): string => `Show ${word(n)} more`;
