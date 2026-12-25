/**
 * What each stage does to the line, and how the title stands. The server
 * decides both, so a wrong answer is in the first paint and stays there.
 */
import { describe, expect, it } from 'vitest';
import { stagesOf } from '$lib/portals/sales/document';
import { letterWidth } from '../letters';
import { priceWidth, smaller, strandsOf, tellStages, titleOf } from './words';

/** A portal of so many stages, as the page load tells of them. */
const stages = (n: number, practices = 2) =>
  stagesOf(
    Array.from({ length: n }, (_, i) => ({
      id: `s${i}`,
      name: `Stage ${i}`,
      gloss: null,
      sortOrder: i,
      practices: Array.from({ length: practices }, (_, k) => ({
        contentId: `p${i}.${k}`,
        slug: null,
        title: `Practice ${k}`,
        contentType: 'audio' as const,
        sortOrder: k,
        durationSeconds: k ? 600 : null,
      })),
    }))
  );
const roles = (n: number) =>
  tellStages(stages(n))
    .map(({ role }) => role)
    .join(' ');

describe('what a stage does', () => {
  it.each([
    [0, ''],
    [1, 'cross'],
    [2, 'cross return'],
    [3, 'cross deep return'],
    [4, 'cross down deep return'],
    [6, 'cross step step down deep return'],
  ])('in a portal of %i', (n, told) => {
    expect(roles(n)).toBe(told);
  });

  it('is back on the left when the day ends, however many stages there are', () => {
    for (let n = 4; n <= 16; n++) {
      const steps = tellStages(stages(n)).flatMap(({ step }) => step ?? []);
      expect(steps).toHaveLength(n - 4);
      expect(steps.at(-1)?.side ?? 'L').toBe('L');
      // Each begins on the side where the one before it ended.
      steps.forEach((step, i) => {
        expect(step.was).toBe(steps[i - 1]?.side ?? 'L');
        expect(step.was === step.side).toBe(step.form === 'hold');
      });
    }
  });

  it('hangs a line for each practice, and one for the rest of many', () => {
    const minutes = (practices: number) =>
      tellStages(stages(1, practices))[0].minutes;
    expect(minutes(0)).toEqual([]);
    // A practice whose length nobody knows still has a line.
    expect(minutes(4)).toEqual([8, 10, 10, 10]);
    expect(minutes(7)).toEqual([8, 10, 10, 40]);
  });
});

describe('the title', () => {
  const TRACK = -0.035;
  const TITLES = [
    'Stillness',
    'Bone Deep',
    'Return to the Shoreline',
    'Transformation Unquestionably',
    'Crossing the river that does not want to be crossed before the rains',
    Array.from({ length: 30 }, (_, i) => `word${i}`).join(' '),
  ];

  it.each(TITLES)('is all there, in order, once: %s', (title) => {
    const { places } = titleOf(title, TRACK);
    expect(places.flat(2).join(' ')).toBe(title);
    expect(places).toHaveLength(title.includes(' ') ? 2 : 1);
    expect(places.flat(2)).not.toContain('');
  });

  it.each(TITLES)('has no line wider than its room: %s', (title) => {
    const { places, wide, phone } = titleOf(title, TRACK);
    const width = (line: string) => letterWidth(line, TRACK);
    for (const line of places.flat()) {
      expect(width(line.join(' ')) * wide).toBeLessThanOrEqual(925.1);
      for (const part of line)
        expect(width(part) * phone).toBeLessThanOrEqual(352.1);
    }
  });

  it('is as large as the drawing has it when it is short', () => {
    expect(titleOf('Bone Deep', TRACK)).toMatchObject({
      wide: 140,
      phone: 70,
      many: false,
      roomy: true,
    });
  });
});

describe('sizes', () => {
  it('sets a long text smaller, and never too small to read', () => {
    expect(smaller('Short', 38)).toBe(1);
    expect(smaller('x'.repeat(152), 38)).toBe(0.5);
    expect(smaller('x'.repeat(9999), 38)).toBe(0.42);
  });

  it('knows that a longer price is wider', () => {
    const wide = (price: string) => priceWidth(price, 'a month', -0.035);
    expect(wide('£1,249.99')).toBeGreaterThan(wide('£69') + 2);
  });

  it('lays a line in the button for each practice, until there are too many to see', () => {
    const cuts = (n: number) =>
      strandsOf(Array.from({ length: n }, () => 10)).match(/\.3\)/g)?.length ??
      0;
    expect([1, 2, 5, 24, 25].map(cuts)).toEqual([0, 2, 8, 46, 0]);
  });
});
