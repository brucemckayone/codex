/**
 * The wall and the place are painted from the brand. Whatever the brand is,
 * the words on them have to be readable: these are the pairs the page uses.
 */
import { describe, expect, it } from 'vitest';
import { type DrawnBrand, MARROW } from '../brand';
import { hex, lum, type Rgb, rgb } from '../colour';
import { touchColours } from './colours';

const contrast = (a: Rgb, b: Rgb) => {
  const [low, high] = [lum(a), lum(b)].sort((x, y) => x - y) as [
    number,
    number,
  ];
  return (high + 0.05) / (low + 0.05);
};

const BRANDS: Record<string, DrawnBrand> = {
  MARROW,
  'a blue one': {
    ...MARROW,
    paper: '#eef3f7',
    words: '#123a7a',
    ink: '#0b1626',
    lights: ['#4f8fe6', '#9ec5ff', '#f0e2b6'],
  },
};

describe.each(Object.entries(BRANDS))('%s', (_, brand) => {
  const colours = touchColours(brand);

  it('can be read on the wall, however deep', () => {
    for (let deep = 0; deep <= 1; deep += 0.1)
      expect(contrast(colours.wall(deep), colours.paper)).toBeGreaterThan(4.5);
  });

  it('can be read on the paper, large and small', () => {
    expect(contrast(colours.words, colours.paper)).toBeGreaterThan(4.5);
    expect(contrast(colours.ink, colours.paper)).toBeGreaterThan(7);
  });

  it('is darker the deeper it goes', () => {
    expect(lum(colours.wall(1))).toBeLessThan(lum(colours.wall(0.5)));
    expect(lum(colours.wall(0.5))).toBeLessThan(lum(colours.wall(0)));
  });
});

describe('a colour as it is written', () => {
  it.each([
    '#f4e8d2',
    '#a80d14',
    '#000000',
    '#ffffff',
  ])('comes back as itself: %s', (written) => {
    expect(hex(rgb(written))).toBe(written);
  });
});
