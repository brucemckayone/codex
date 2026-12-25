// @vitest-environment node

/**
 * What only "Where you touch" does, as the server sends it. What every drawn
 * page has to hold is asked of it too, in `../pages.ssr.test.ts`.
 */
import { describe, expect, it, vi } from 'vitest';
import { PORTALS } from '$lib/portals/sales/__fixtures__/portals';
import type { SalesInput } from '$lib/portals/sales/chapters';

vi.mock('$app/environment', () => ({ browser: false, dev: true }));
// The theatre is the app's own, and is not drawn until the film is pressed.
vi.mock('$lib/components/ui/IntroVideoModal/IntroVideoModal.svelte', () => ({
  default: () => {},
}));

const { serverPage } = await import('../__fixtures__/server-page');
const { default: Touch } = await import('./Touch.svelte');
const page = (input: SalesInput) => serverPage(Touch, input);

describe('a portal with little or much in it', () => {
  it('has a small bar to say where you are, or to buy; not when it can do neither', () => {
    expect(page(PORTALS.bare).all('nav.bar')).toHaveLength(0);
    expect(page(PORTALS.closed).all('nav.bar')).toHaveLength(1);
    const { stages } = PORTALS.bare;
    expect(page({ ...PORTALS.two, stages }).all('nav.bar')).toHaveLength(1);
  });

  it('marks each stage in the bar while there is room for a thumb on each', () => {
    const { stages } = PORTALS.many;
    const bar = (n: number) => {
      const shown = page({ ...PORTALS.many, stages: stages.slice(0, n) });
      return [
        shown.all('nav.bar ol:not(.roomy) a').length,
        shown.all('nav.bar ol.roomy a').length,
        shown.text('nav.bar .count'),
      ];
    };
    expect(bar(4)).toEqual([4, 0, '']);
    // On a phone they give way to a count, and with more of them everywhere.
    expect(bar(6)).toEqual([0, 6, 'six stages']);
    expect(bar(12)).toEqual([0, 0, 'twelve stages']);
  });

  it('counts the stages only when there is more than one to count', () => {
    expect(page(PORTALS.two).text('#stage-1 .sum')).toBe(
      'The first of two stages. Two practices.'
    );
    expect(page(PORTALS.bare).text('#stage-1 .sum')).toBe(
      'One practice, 9 min.'
    );
  });

  it('has no wall, and no bar, before it has a stage; it still sells', () => {
    const shown = page(PORTALS.empty);
    expect(shown.all('canvas, nav.bar, #whole')).toHaveLength(0);
    expect(shown.all('form')).toHaveLength(1);
  });

  it('puts a long stage behind one press, all of it already in the page', () => {
    const shown = page(PORTALS.many);
    const more = shown.all('details');
    expect(more).toHaveLength(1);
    expect(shown.read(more[0]?.querySelector('summary'))).toContain(
      'Show the other ten'
    );
    expect(more[0]?.querySelectorAll('.row')).toHaveLength(10);
  });
});
