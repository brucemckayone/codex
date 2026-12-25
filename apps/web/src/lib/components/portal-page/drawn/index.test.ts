/**
 * Which page a portal is drawn with. The one that matters most: a space
 * without the drawn look gets null, so it keeps today's page.
 */
import { PORTAL_PAGE_IDS } from '@codex/validation/pure';
import { describe, expect, it, vi } from 'vitest';
import { LOOK_PREVIEW } from '$lib/look/preview';
import { drawnSalesPage, pageIdOf } from './index';

// The theatre brings the whole film player with it, and is not what this is about.
vi.mock('$lib/components/ui/IntroVideoModal/IntroVideoModal.svelte', () => ({
  default: () => {},
}));

const space = (slug: string, look?: string) => ({
  slug,
  brandFineTune: {
    tokenOverrides: look ? JSON.stringify({ 'org-look': look }) : null,
  },
});
const MARROW = 'of-blood-and-bones';
const event = { depends: vi.fn() };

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
    const drawn = await drawnSalesPage(event, space(MARROW, 'drawn'), {
      page: 'touch',
    });
    expect(drawn?.id).toBe('touch');
    expect(drawn?.Page).toBeTypeOf('function');
    expect(drawn?.Shell).toBeTypeOf('function');
    expect(drawn?.sheets).toHaveLength(2);
    // It reads the page's whole code, which a busy machine is slow at.
  }, 60_000);

  it.each([
    ['no look', space(MARROW)],
    ['the platform look', space(MARROW, 'house')],
    ['a look nobody knows', space(MARROW, 'sparkly')],
    ['another space that asks for it', space('somebody-else', 'drawn')],
    ['no space at all', null],
  ])('gives null for %s', async (_, org) => {
    expect(await drawnSalesPage(event, org, { page: 'touch' })).toBeNull();
  });

  it('is asked again when the brand page tries a look on', async () => {
    event.depends.mockClear();
    await drawnSalesPage(event, space(MARROW), {});
    expect(event.depends).toHaveBeenCalledWith(LOOK_PREVIEW);
  });
});
