// @vitest-environment node

/**
 * The drawn sales pages paint in the look's own colours. They hold them as
 * numbers, so this holds the two together: change a token in the look and
 * this says which one the pages still have wrong.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MARROW } from './brand';
import { letterWidth } from './letters';

const sheet = readFileSync(
  new URL('../../../look/drawn/styles/tokens.css', import.meta.url),
  'utf8'
);
/** A token as the light look sets it: the first time it is given. */
const token = (name: string) =>
  new RegExp(`^\\s*${name}:\\s*([^;]+);`, 'm').exec(sheet)?.[1]?.trim();
/** `#fff` and `#ffffff` are one colour. */
const long = (hex: string | undefined) =>
  hex?.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3').toLowerCase();

describe("MARROW's brand is the look's", () => {
  it.each([
    ['paper', '--color-background', MARROW.paper],
    ['big words', '--color-heading', MARROW.words],
    ['small words', '--color-text', MARROW.ink],
    ['what is pressed', '--color-interactive', MARROW.primary],
    ['words on it', '--color-on-interactive', MARROW.onPrimary],
  ])('%s: %s', (_, name, own) => {
    expect(long(token(name))).toBe(own);
  });

  it('its type and its corners', () => {
    // The stand-in worn until the letters arrive is not part of the brand.
    const own = (family: string | undefined) =>
      family?.replace(" 'Libre Baskerville-fallback',", '');
    expect(own(token('--font-body'))).toBe(own(MARROW.body));
    expect(token('--font-heading')).toBe('var(--font-body)');
    expect(MARROW.head.family).toBe(MARROW.body);
    expect(token('--radius')).toBe(MARROW.radius);
  });
});

describe('how wide its letters are, known before they arrive', () => {
  it('counts every letter, and the room between them', () => {
    expect(letterWidth('Bone Deep', 0)).toBeGreaterThan(letterWidth('Bone', 0));
    expect(letterWidth('MMM', 0)).toBeGreaterThan(letterWidth('iii', 0) * 2);
    expect(letterWidth('Bone', 0) - letterWidth('Bone', -0.035)).toBeCloseTo(
      4 * 0.035,
      1
    );
    expect(letterWidth('', 0)).toBe(0);
  });

  it('has a width for a letter it has never met', () => {
    const met = letterWidth('n', 0);
    for (const letter of ['ж', '木', 'ü', '’'])
      expect(letterWidth(letter, 0)).toBeGreaterThan(met * 0.2);
  });
});
