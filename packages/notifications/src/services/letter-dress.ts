/**
 * How a letter to a space's members looks: its paper, its words and its
 * button, by day and in the dark, as the tokens the templates name.
 *
 * A mail program reads no stylesheet of ours and no custom property, and some
 * drop the styles in the head, so every colour is a plain hex the template
 * writes on each element. The dark set is for the programs that ask for one
 * (Apple's Mail); Gmail turns the day colours by itself.
 */
import {
  contrastRatio,
  type Look,
  relativeLuminance,
} from '@codex/validation/pure';

interface Paper {
  paper: string;
  ink: string;
  /** The quieter words: the names of the details, and the foot. */
  soft: string;
  line: string;
  heading: string;
}
interface Dressed extends Paper {
  button: string;
  buttonInk: string;
}

const SANS =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const SERIF = "Georgia,'Times New Roman',serif";

/** AA for words of any size. */
const READABLE = 4.5;
/** Under this a button's edge is not seen on its paper. */
const SEEN = 1.5;

/** The drawn look's parchment and red, from its own stylesheet (apps/web `look/drawn/styles/tokens.css`). */
const DRAWN: { day: Dressed; dark: Dressed } = {
  day: {
    paper: '#f4e8d2',
    ink: '#2a0d0f',
    soft: '#5e3430',
    line: '#d9b39a',
    heading: '#a80d14',
    button: '#a80d14',
    buttonInk: '#ffffff',
  },
  dark: {
    paper: '#1a0304',
    ink: '#f7ecd9',
    soft: '#dcc3b0',
    line: '#6a2a26',
    heading: '#f9dcc0',
    button: '#c1121c',
    buttonInk: '#ffffff',
  },
};

const DAY: Paper = {
  paper: '#ffffff',
  ink: '#1c2024',
  soft: '#565d66',
  line: '#dfe3e8',
  heading: '#1c2024',
};
const DARK: Paper = {
  paper: '#15171b',
  ink: '#eceef1',
  soft: '#b3bac3',
  line: '#343941',
  heading: '#eceef1',
};

export interface LetterBrand {
  look: Look;
  primaryColor: string;
  backgroundColor: string | null;
}

/** The look's tokens for one brand. Every pair of words and ground reads at AA. */
export function letterDress(brand: LetterBrand): Record<string, string> {
  const drawn = brand.look === 'drawn';
  const day = drawn ? DRAWN.day : dressed(dayPaper(brand), brand.primaryColor);
  const dark = drawn ? DRAWN.dark : dressed(DARK, brand.primaryColor);
  return {
    lookFont: drawn ? SERIF : SANS,
    lookWeight: drawn ? '400' : '700',
    ...tokens(day, ''),
    ...tokens(dark, 'Dark'),
  };
}

/** Its own background where our words read on it, else white. */
function dayPaper({ backgroundColor }: LetterBrand): Paper {
  const reads =
    backgroundColor !== null &&
    (contrastRatio(DAY.soft, backgroundColor) ?? 0) >= READABLE;
  return reads ? { ...DAY, paper: backgroundColor } : DAY;
}

/** The brand's main colour on the button, or the words' own where it would not be seen. */
function dressed(on: Paper, primary: string): Dressed {
  const seen = (contrastRatio(primary, on.paper) ?? 0) >= SEEN;
  const button = seen ? primary : on.ink;
  return { ...on, button, buttonInk: inkOver(button) };
}

/** White or black, whichever reads better: one of them is always over 4.5. */
function inkOver(fill: string): string {
  const luminance = relativeLuminance(fill) ?? 0;
  return luminance < 0.1791 ? '#ffffff' : '#000000';
}

function tokens(set: Dressed, when: '' | 'Dark'): Record<string, string> {
  return Object.fromEntries(
    Object.entries(set).map(([part, hex]) => [
      `look${part.charAt(0).toUpperCase()}${part.slice(1)}${when}`,
      hex,
    ])
  );
}
