/**
 * Which page a portal is drawn with. The one that matters most: a space
 * without the drawn look gets null, so it keeps today's page.
 */
import { describe, expect, it } from 'vitest';
import { PORTAL_PAGE_IDS } from '$lib/page-builder/kit/model/ids';
import { drawnSalesPage, pageIdOf } from './index';

const space = (slug: string, look?: string) => ({
  slug,
  brandFineTune: {
    tokenOverrides: look ? JSON.stringify({ 'org-look': look }) : null,
  },
});
const MARROW = 'of-blood-and-bones';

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
    const drawn = await drawnSalesPage(space(MARROW, 'drawn'), {
      page: 'touch',
    });
    expect(drawn?.id).toBe('touch');
    expect(drawn?.Page).toBeTypeOf('function');
    expect(drawn?.Shell).toBeTypeOf('function');
    expect(drawn?.sheets).toHaveLength(2);
  });

  it.each([
    ['no look', space(MARROW)],
    ['the platform look', space(MARROW, 'house')],
    ['a look nobody knows', space(MARROW, 'sparkly')],
    ['no space at all', null],
  ])('gives null for %s', async (_, org) => {
    expect(await drawnSalesPage(org, { page: 'touch' })).toBeNull();
  });
});
