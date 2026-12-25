/**
 * Which page a portal names, and which one draws it. The studio's picker and
 * the live page both ask here.
 */
import { PORTAL_PAGE_IDS } from '@codex/validation/pure';
import { describe, expect, it } from 'vitest';
import { DRAWN_PAGES, drawnPageOf, pageIdOf } from './drawn-pages';

/** Nothing chosen, or nothing that is a page. */
const UNSET = [undefined, null, 'touch', {}, { page: 'nonsense' }, { page: 3 }];

describe('the page a portal names', () => {
  it.each(PORTAL_PAGE_IDS)('knows %s', (page) => {
    expect(pageIdOf({ page })).toBe(page);
  });

  it.each(UNSET)('takes the default for %o', (design) => {
    expect(pageIdOf(design)).toBe('through');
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

  it('is the default page for a portal that chose none, as soon as that is in', () => {
    expect(drawnPageOf({})).toBe(drawnPageOf({ page: 'through' }));
  });
});
