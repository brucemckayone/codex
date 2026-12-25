/**
 * Which page a portal is drawn with. The one that matters most: a space
 * without the drawn look gets null, so it keeps today's page.
 */
import { PORTAL_PAGE_IDS } from '@codex/validation/pure';
import { describe, expect, it, vi } from 'vitest';
import { LOOK_PREVIEW } from '$lib/look/preview';
import { DRAWN_PAGES } from '$lib/portals/sales/drawn-pages';
import { drawnSalesPage, pageIdOf } from './index';

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }));
// A dropped request leaves a sheet at a new address, and only that one works.
vi.mock('$lib/look/sheet-is-here', () => ({
  sheetIsHere: async (url: string) => `${url}?again=1`,
}));
vi.mock('$lib/observability', () => ({
  logger: { warn, error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
// Which page is chosen is asked here, not what it draws (`Touch.ssr.test.ts`,
// and the route's own test, read the real ones).
vi.mock('./SalesPage.svelte', () => ({ default: () => {} }));
vi.mock('./touch/Touch.svelte', () => ({ default: () => {} }));
// Vitest reads every stylesheet as nothing, its address too.
vi.mock('./shell.css?url', () => ({ default: '/shell.css' }));
vi.mock('./touch/touch.css?url', () => ({ default: '/touch.css' }));

const space = (slug: string, look?: string) => ({
  slug,
  brandFineTune: {
    tokenOverrides: look ? JSON.stringify({ 'org-look': look }) : null,
  },
});
const MARROW = 'of-blood-and-bones';
/** Opening a portal's page in this space, as the route's load is told of it. */
const visit = (org: ReturnType<typeof space> | null, slug = org?.slug) => ({
  depends: vi.fn(),
  params: { slug },
  parent: vi.fn(async () => ({ org })),
});

describe('the page a portal names', () => {
  it.each(PORTAL_PAGE_IDS)('knows %s', (page) => {
    expect(pageIdOf({ page })).toBe(page);
  });

  it.each([
    undefined,
    null,
    'touch',
    {},
    { page: 'nonsense' },
    { page: 3 },
  ])('takes the default for %o', (design) => {
    expect(pageIdOf(design)).toBe('through');
  });
});

describe('who gets a drawn page', () => {
  it('gives a drawn space its page, its shell and both stylesheets', async () => {
    const drawn = await drawnSalesPage(visit(space(MARROW, 'drawn')), {
      page: 'touch',
    });
    expect(drawn?.id).toBe('touch');
    expect(drawn?.Page).toBeTypeOf('function');
    expect(drawn?.Shell).toBeTypeOf('function');
    expect(drawn?.sheets).toEqual(['/shell.css?again=1', '/touch.css?again=1']);
  });

  it.each([
    ...PORTAL_PAGE_IDS,
    undefined,
  ])('draws %s with a page a creator can be offered', async (page) => {
    const drawn = await drawnSalesPage(visit(space(MARROW, 'drawn')), {
      page,
    });
    expect(DRAWN_PAGES).toContain(drawn?.id);
  });

  it.each(DRAWN_PAGES)('draws %s itself, not a stand-in', async (page) => {
    const here = visit(space(MARROW, 'drawn'));
    expect((await drawnSalesPage(here, { page }))?.id).toBe(page);
  });

  it.each([
    ['no look', space(MARROW)],
    ['the platform look', space(MARROW, 'house')],
    ['a look nobody knows', space(MARROW, 'sparkly')],
    ['another space that asks for it', space('somebody-else', 'drawn')],
    ['no space at all', null],
  ])('gives null for %s', async (_, org) => {
    expect(await drawnSalesPage(visit(org), { page: 'touch' })).toBeNull();
  });

  it('asks nothing of a space that may not have the look, not even which it has', async () => {
    const elsewhere = visit(space('somebody-else', 'drawn'));
    await drawnSalesPage(elsewhere, { page: 'touch' });
    expect(elsewhere.parent).not.toHaveBeenCalled();
  });

  it('is asked again when the brand page tries a look on', async () => {
    const here = visit(space(MARROW));
    await drawnSalesPage(here, {});
    expect(here.depends).toHaveBeenCalledWith(LOOK_PREVIEW);
  });

  it("leaves the portal to today's page when its parts do not come", async () => {
    vi.resetModules();
    vi.doMock('./touch/Touch.svelte', () => {
      throw new Error('That version is gone');
    });
    const later = await import('./index');
    expect(
      await later.drawnSalesPage(visit(space(MARROW, 'drawn')), {})
    ).toBeNull();
    expect(warn).toHaveBeenCalledOnce();
    vi.doUnmock('./touch/Touch.svelte');
  });
});
