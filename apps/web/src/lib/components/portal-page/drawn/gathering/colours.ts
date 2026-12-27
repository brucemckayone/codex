/**
 * Every colour of "The gathering", from the brand's pair: it is printed in the
 * colour of the words, on the paper. In the dark the pair turns round. PURE,
 * so the server writes them into the page.
 */
import type { DrawnBrand } from '../brand';
import { blended, hex, type Rgb, rgb } from '../colour';

export interface GatheringColours {
  paper: string;
  /** The dark, made from the same colour. */
  night: string;
  /** What everything is printed in. */
  line: string;
  /** The one line: the same colour dried nearly to black. It becomes the full colour by the return. */
  you: string;
  /** What is printed in the dark, and the one warm thing there. */
  bone: string;
  warm: string;
  /** Only ever the button, and the last of the line, which runs into it. */
  button: string;
  /** From `you`, and from the dark, to the full colour: 0 to 1. */
  drying: (t: number) => string;
  dawning: (t: number) => string;
}

const WHITE: Rgb = [1, 1, 1];
/** With so much black in it, as ink on a palette. */
const darker = (colour: string, much: number): string =>
  `#${[1, 3, 5]
    .map((at) =>
      Math.round(Number.parseInt(colour.slice(at, at + 2), 16) * (1 - much))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;
const between = (a: string, b: string) => {
  const [from, to] = [rgb(a), rgb(b)];
  return (t: number): string => {
    if (t <= 0) return a;
    return t >= 1 ? b : hex(blended(from, to, t));
  };
};

export function gatheringColours(brand: DrawnBrand): GatheringColours {
  const { paper, words, primary, lights } = brand;
  const you = darker(words, 0.56);
  const night = darker(words, 0.72);
  const bone = blended(rgb(paper), WHITE, 0.12);
  return {
    paper,
    night,
    line: words,
    you,
    bone: hex(bone),
    warm: hex(blended(bone, rgb(lights[2]), 0.24)),
    button: primary,
    drying: between(you, words),
    dawning: between(night, words),
  };
}

/** The same colour, let through: 0 to 1. */
export const thin = (colour: string, much: number): string =>
  `${colour}${Math.round(Math.min(1, Math.max(0, much)) * 255)
    .toString(16)
    .padStart(2, '0')}`;
