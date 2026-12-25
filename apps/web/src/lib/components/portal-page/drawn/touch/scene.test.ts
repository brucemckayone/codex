/**
 * When the picture may stand still. A frame is only asked for where something
 * lives by itself: too few and a swaying tree stops, too many and a phone
 * draws bare paper thirty times a second.
 */
import { describe, expect, it } from 'vitest';
import { stirs } from './scene';
import type { Box } from './shape';
import type { Shown } from './view';

const SCREEN: Box = { l: 0, r: 1440, t: 5000, b: 5900 };

/** The last opening, on the paper under the price: full day, and no tree. */
const paper = (over: Partial<Shown> = {}): Shown => ({
  id: 'lifting',
  bands: [],
  wide: 1440,
  l: -400,
  r: 1840,
  t: 4000,
  b: 7000,
  ex: 720,
  ey: 5400,
  amp: 20,
  wave: 900,
  seed: 1,
  thick: 0.3,
  light: 1,
  haze: 0,
  day: 1,
  dawn: 0,
  tree: [900, 5700, 400, 0],
  air: [0, 0, 0, 1000],
  ...over,
});
const picture = (ready: boolean) => ({ ready, shape: 1.5, since: 0 });

describe('stirs', () => {
  it('lets bare paper stand still', () => {
    expect(stirs(paper(), SCREEN)).toBe(false);
  });

  it.each<[string, Partial<Shown>]>([
    ['a tree', { tree: [900, 5700, 400, 0.8] }],
    ['only the foot of a tree', { tree: [900, 5020, 400, 0.8] }],
    ['the mist before full day', { day: 0.9 }],
    ['an opening that knows no day', { day: undefined }],
    ['the low light', { dawn: 0.4 }],
    ['a photograph, which may still be coming in', { pic: picture(true) }],
  ])('goes on for %s', (_what, over) => {
    expect(stirs(paper(over), SCREEN)).toBe(true);
  });

  it.each<[string, Partial<Shown>]>([
    ['a tree that has gone up out of sight', { tree: [900, 4990, 400, 0.8] }],
    ['a tree still below', { tree: [900, 6400, 400, 0.8] }],
    ['a photograph that has not come', { pic: picture(false) }],
    ['an opening above the screen', { day: 0, t: 3000, b: 4900 }],
    ['an opening below it', { day: 0, t: 6000, b: 7000 }],
    [
      'one that has still to come in from the side',
      { day: 0, l: 700, dx: 800 },
    ],
  ])('stops for %s', (_what, over) => {
    expect(stirs(paper(over), SCREEN)).toBe(false);
  });
});
