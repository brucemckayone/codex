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
  70: '%uß',
  71: 'Phn',
  73: '_–',
  74: '0…',
  75: 'ELY',
  79: 'BZ',
  80: 'AV',
  81: 'KR',
  82: 'CT',
  84: 'X',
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
