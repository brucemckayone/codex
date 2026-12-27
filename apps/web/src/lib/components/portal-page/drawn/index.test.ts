/**
 * Which page a portal is drawn with. The one that matters most: a space
 * without the drawn look gets null, so it keeps today's page.
 */
import { describe, expect, it, vi } from 'vitest';
import { LOOK_PREVIEW } from '$lib/look/preview';
import { DRAWN_PAGES } from '$lib/portals/sales/drawn-pages';
import { drawnSalesPage } from './index';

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
vi.mock('./through/Through.svelte', () => ({
  default: function through() {},
}));
vi.mock('./gathering/Gathering.svelte', () => ({
  default: function gathering() {},
}));
vi.mock('./light/Light.svelte', () => ({
  default: function light() {},
}));
vi.mock('./touch/Touch.svelte', () => ({
  default: function touch() {},
}));
vi.mock('./around/Around.svelte', () => ({
  default: function around() {},
}));
// Vitest reads every stylesheet as nothing, its address too.
vi.mock('./shell.css?url', () => ({ default: '/shell.css' }));
vi.mock('./through/through.css?url', () => ({ default: '/through.css' }));
vi.mock('./gathering/gathering.css?url', () => ({ default: '/gathering.css' }));
vi.mock('./light/light.css?url', () => ({ default: '/light.css' }));
vi.mock('./touch/touch.css?url', () => ({ default: '/touch.css' }));
vi.mock('./around/around.css?url', () => ({ default: '/around.css' }));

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

  it.each(DRAWN_PAGES)('draws %s itself, not a stand-in', async (page) => {
    const drawn = await drawnSalesPage(visit(space(MARROW, 'drawn')), { page });
    expect(drawn?.id).toBe(page);
    // Its own parts, and its own stylesheet with them.
    expect(drawn?.Page.name).toBe(page);
    expect(drawn?.sheets).toEqual([
      '/shell.css?again=1',
      `/${page}.css?again=1`,
    ]);
  });

  it.each([
    ['chose none', {}],
    ['chose one that is not in the app yet', { page: 'between' }],
  ])('draws the default for a portal that %s', async (_, design) => {
    const drawn = await drawnSalesPage(visit(space(MARROW, 'drawn')), design);
    expect(drawn?.id).toBe('gathering');
    expect(drawn?.Page.name).toBe('gathering');
    expect(warn).not.toHaveBeenCalled();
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
      await later.drawnSalesPage(visit(space(MARROW, 'drawn')), {
        page: 'touch',
      })
    ).toBeNull();
    expect(warn).toHaveBeenCalledOnce();
    vi.doUnmock('./touch/Touch.svelte');
  });
});
