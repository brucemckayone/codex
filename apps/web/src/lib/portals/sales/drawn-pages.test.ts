/**
 * Which page a portal names, and which one draws it. The studio's picker and
 * the live page both ask here.
 */
import { DEFAULT_PORTAL_PAGE, PORTAL_PAGE_IDS } from '@codex/validation/pure';
import { describe, expect, it } from 'vitest';
import { DRAWN_PAGES, drawnPageOf, pageIdOf } from './drawn-pages';

/** Nothing chosen, or nothing that is a page. */
const UNSET = [undefined, null, 'touch', {}, { page: 'nonsense' }, { page: 3 }];

describe('the page a portal names', () => {
  it.each(PORTAL_PAGE_IDS)('knows %s', (page) => {
    expect(pageIdOf({ page })).toBe(page);
  });

  it.each(UNSET)('takes the default for %o', (design) => {
    expect(pageIdOf(design)).toBe('gathering');
  });
});

describe('the page that draws it', () => {
  it.each(DRAWN_PAGES)('is %s itself, once that is in the app', (page) => {
    expect(drawnPageOf({ page })).toBe(page);
  });

  it.each([
    ...PORTAL_PAGE_IDS.map((page) => ({ page })),
    ...UNSET,
  ])('is always one a creator can be offered: %o', (design) => {
    expect(DRAWN_PAGES).toContain(drawnPageOf(design));
  });

  it.each(
    UNSET
  )('is the default for a portal that chose none: %o', (design) => {
    expect(drawnPageOf(design)).toBe(DEFAULT_PORTAL_PAGE);
  });

  it('is the default for a page that is not in the app yet', () => {
    const drawn: readonly string[] = DRAWN_PAGES;
    const waiting = PORTAL_PAGE_IDS.filter((page) => !drawn.includes(page));
    expect(waiting.map((page) => drawnPageOf({ page }))).toEqual(
      waiting.map(() => DEFAULT_PORTAL_PAGE)
    );
  });

  it("is offered in the studio's own order, the default first", () => {
    const drawn: readonly string[] = DRAWN_PAGES;
    expect(PORTAL_PAGE_IDS.filter((page) => drawn.includes(page))).toEqual(
      DRAWN_PAGES
    );
    expect(DRAWN_PAGES[0]).toBe(DEFAULT_PORTAL_PAGE);
  });
});
