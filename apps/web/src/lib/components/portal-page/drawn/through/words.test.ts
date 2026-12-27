/** The rooms' colours, and how large the words on their walls are. */
import { describe, expect, it } from 'vitest';
import { stageArc } from '$lib/components/ui/PortalWorld/world-model';
import { pageFiles, saidIn } from '../__fixtures__/sheets';
import { type DrawnBrand, MARROW } from '../brand';
import { contrast, lum, type Rgb, rgb } from '../colour';
import { roomsOf } from './colours';
import { nameSize, titleSize } from './words';

const stages = (n: number) =>
  Array.from({ length: n }, (_, i) => stageArc(i, n));
const COVERS: (readonly Rgb[] | null)[] = [
  null,
  ['#d1774d', '#1d5dd1', '#d14fae'].map(rgb),
  ['#d19c4f', '#4f7fd1', '#88d14f'].map(rgb),
  ['#808080'].map(rgb),
];
const BRANDS: Record<string, DrawnBrand> = {
  MARROW,
  'a blue one': {
    ...MARROW,
    primary: '#1f5c9c',
    lights: ['#4f8fe6', '#9ec5ff', '#f0e2b6'],
  },
};

describe.each(Object.entries(BRANDS))('the rooms of %s', (_, brand) => {
  it.each([
    1, 2, 4, 12,
  ])('can be read on, all %i of them, whatever the cover', (n) => {
    for (const cover of COVERS)
      for (const night of [true, false]) {
        const { wall, glow, day } = roomsOf(brand, stages(n), cover, night);
        expect(wall).toHaveLength(n + 1);
        expect(glow).toHaveLength(n + 2);
        for (const colour of wall)
          expect(contrast(colour, rgb(brand.paper))).toBeGreaterThan(7);
        expect(day).toEqual(rgb(brand.paper));
      }
  });

  it('are darker the further down, and lighter where it gets light', () => {
    const { wall } = roomsOf(brand, stages(5), null, false);
    const down = wall.slice(1, 5).map(lum);
    expect(down).toEqual([...down].sort((a, b) => b - a));
    expect(lum(wall[5])).toBeGreaterThan(lum(wall[1]));
  });
});

it('sets a short title larger than a long one', () => {
  expect(titleSize('Stillness')).toBe('l0');
  expect(titleSize('Bone Deep in the Dark')).toBe('l1');
  expect(titleSize('x'.repeat(30))).toBe('l2');
  expect(titleSize('x'.repeat(60))).toBe('l3');
  expect(nameSize('The descent')).toBe('l1');
});

// The picture is put away once you are out, and the dark wall once stood over the page in its place.
it('stands in the light once you are out, with no picture behind the page', () => {
  const sheet = pageFiles.find(({ name }) => name === 'through')?.sheet ?? '';
  const said = saidIn(sheet).filter(({ selector }) =>
    selector.includes('[data-out]')
  );
  expect(
    said.filter(({ property }) => property === 'visibility').length
  ).toBeGreaterThan(0);
  expect(
    said
      .filter(
        ({ selector, property }) =>
          property === 'background' && selector.endsWith('[data-out]')
      )
      .map(({ value }) => value)
  ).toEqual(['var(--paper)']);
});
