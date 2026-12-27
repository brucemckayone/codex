/**
 * How wide the brand's type is, in letters' own heights, without a browser:
 * the server sizes a page's big words with this, so they are the right size
 * in the first paint and do not move when the letters arrive. PURE.
 *
 * Libre Baskerville at 600, measured in Chromium at 1000px on 2026-12-25.
 * Summed letter by letter (no kerning) a title comes within 1% of the real
 * thing. An accented letter is as wide as its plain one.
 */
const WIDTHS: Readonly<Record<number, string>> = {
  21: "'",
  25: '‘’',
  26: '.',
  27: ' ,\u00a0',
  28: ':',
  29: '`|´',
  30: ';',
  31: '!¡',
  32: 'j',
  34: '()',
  35: 'il{}',
  38: 't"',
  39: '[]',
  40: '?J¿',
  42: 'I',
  43: 'f',
  44: '1',
  45: '“”',
  46: '-s',
  47: '/\\•',
  49: '^r',
  50: '*',
  51: '7',
  53: '«»',
  56: '+cz~',
  57: 'a',
  58: 'e',
  59: '5<>',
  61: 'g',
  62: '=v',
  63: '38',
  64: '24$xy',
  65: 'k',
  66: '69So',
  67: 'bq',
  68: 'F',
  69: '#dp',
  70: '%uß£',
  71: 'Phn',
  73: '_–',
  74: '0…',
  75: 'ELY€',
  79: 'BZ',
  80: 'AV',
  81: 'KR',
  82: 'CT',
  84: 'X¥',
  87: 'GU',
  88: 'wæ',
  89: '&',
  91: 'D',
  93: 'N',
  94: 'HOØ',
  95: 'Q',
  102: 'œ',
  105: '@',
  110: 'm',
  111: 'Æ',
  113: 'M—',
  117: 'Œ',
  121: 'W',
};
const LETTERS = new Map(
  Object.entries(WIDTHS).flatMap(([width, letters]) =>
    [...letters].map((letter) => [letter, Number(width) / 100] as const)
  )
);
/** A letter this type does not have comes from another, and is taken for a wide one. */
const UNKNOWN = 1;

/** track: the space between letters, in letters' own heights. */
export function letterWidth(text: string, track: number): number {
  let wide = 0;
  for (const letter of text) {
    const known =
      LETTERS.get(letter) ?? LETTERS.get(letter.normalize('NFD').charAt(0));
    wide += (known ?? UNKNOWN) + track;
  }
  return wide;
}

/** The widest word, in letters' own heights: no line can be narrower than it. */
export const widestWord = (text: string, track: number): number =>
  Math.max(
    1,
    ...text
      .trim()
      .split(/\s+/)
      .map((one) => letterWidth(one, track))
  );

/** What is smaller beside a price ("a month"), as a share of its size: `shell.css` says the same. */
const PER = 0.44;
/** share: for a page that sets it smaller still. */
export const priceWidth = (
  price: string,
  per: string,
  track: number,
  share = PER
): number => letterWidth(price, track) + share * letterWidth(` ${per}`, track);

/** Letters that reach under their line, and so can touch a tall one in the next where large lines are set close. */
const HANGS = /[gjpqyQ,;]/;
/** Lines this far apart, in letters' own heights, never touch. The stylesheets say it too. */
export const APART = 1.1;
export const hangs = (lines: readonly string[]): boolean =>
  lines.slice(0, -1).some((line) => HANGS.test(line));

/** A text in lines. */
export interface Broken {
  /** After how many words each line ends. */
  ends: number[];
  /** The widest line, in letters' own heights. */
  em: number;
}
/** The same words broken for a wide window and for a phone's (`Lines.svelte`). */
export interface Lines {
  words: string[];
  wide: Broken;
  tall: Broken;
}

export const wordsOf = (text: string): string[] => text.trim().split(/\s+/);

/**
 * The evenest way to break words into n lines: the widest is as narrow as it
 * can be, and of those the one whose lines are most alike, so no word stands
 * alone that need not.
 */
export function evenLines(
  words: readonly string[],
  n: number,
  track: number
): Broken {
  type Way = Broken & { rough: number };
  const most = Math.max(1, Math.min(n, words.length));
  const known = new Map<number, Way>();
  const go = (from: number, left: number): Way => {
    const key = from * (most + 1) + left;
    const had = known.get(key);
    if (had) return had;
    const wide = (to: number) =>
      letterWidth(words.slice(from, to).join(' '), track);
    let best: Way = { ends: [words.length], em: Infinity, rough: Infinity };
    if (left === 1) {
      const em = wide(words.length);
      best = { ends: [words.length], em, rough: em ** 2 };
    } else
      for (let to = from + 1; to <= words.length - left + 1; to++) {
        const own = wide(to);
        const rest = go(to, left - 1);
        const em = Math.max(own, rest.em);
        const rough = own ** 2 + rest.rough;
        if (em < best.em || (em === best.em && rough < best.rough))
          best = { ends: [to, ...rest.ends], em, rough };
      }
    known.set(key, best);
    return best;
  };
  const { ends, em } = go(0, most);
  return { ends, em };
}
