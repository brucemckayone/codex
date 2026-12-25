/**
 * What the drawn sales pages take from the brand. Red on cream parchment (the
 * owner, 2026-12-23): `paper` is the ground, `words` big words and anything
 * drawn, `ink` small words. They are the look's own tokens
 * (`$lib/look/drawn/styles/tokens.css`; `brand.test.ts` holds the two
 * together): a page that paints light needs them as numbers, on the server too.
 *
 * MARROW's, because the drawn look is MARROW's alone for now. A second brand
 * brings its own set of these and nothing else changes.
 */
export interface DrawnBrand {
  paper: string;
  words: string;
  ink: string;
  primary: string;
  onPrimary: string;
  /** Three lights, for a sunrise or an evening. */
  lights: readonly [string, string, string];
  /** The type the big words are set in, as a canvas measures it. With the app's own stand-in, which is as wide: nothing moves when the letters arrive. */
  head: { family: string; weight: number; track: number };
  /** And the small ones. */
  body: string;
  radius: string;
}

export const MARROW: DrawnBrand = {
  paper: '#f4e8d2',
  words: '#a80d14',
  ink: '#2a0d0f',
  primary: '#e11d48',
  onPrimary: '#ffffff',
  lights: ['#e11d48', '#f97316', '#fbbf24'],
  head: {
    family: "'Libre Baskerville', 'Libre Baskerville-fallback', Georgia, serif",
    weight: 600,
    track: -0.035,
  },
  body: "'Libre Baskerville', 'Libre Baskerville-fallback', Georgia, serif",
  radius: '0.95rem',
};
