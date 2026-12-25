import { LOOK_KEY } from '@codex/validation/pure';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ browser: false, dev: true }));

type Pages = typeof import('./pages');
let pages: Pages;
beforeEach(async () => {
  vi.resetModules();
  pages = await import('./pages');
});

const org = (slug: string, look?: string) => ({
  slug,
  brandFineTune: {
    tokenOverrides: look ? JSON.stringify({ [LOOK_KEY]: look }) : null,
  },
});
const MARROW = org('of-blood-and-bones', 'drawn');

describe('a page', () => {
  const event = (o: ReturnType<typeof org>, order: string[] = []) => ({
    depends: vi.fn(),
    params: { slug: o.slug },
    parent: vi.fn(async () => {
      order.push('org');
      return { org: o };
    }),
  });
  const page = (order: string[] = []) =>
    vi.fn(async () => {
      order.push('page');
      return { default: (() => {}) as never, sheet: 'own.css' };
    });

  it('is asked for before the org is known, so the two are one wait', async () => {
    const order: string[] = [];
    const drawn = await pages.drawnPage(event(MARROW, order), page(order));
    expect(drawn).toMatchObject({ sheet: 'own.css' });
    expect(order).toEqual(['page', 'org']);
  });

  it('is never asked for in a space that may not have a look, and nothing waits there', async () => {
    const other = event(org('studio-alpha', 'drawn'));
    const read = page();
    expect(await pages.drawnPage(other, read)).toBeNull();
    expect(read).not.toHaveBeenCalled();
    expect(other.parent).not.toHaveBeenCalled();
  });

  it('is today’s for somebody the layout draws no look for', async () => {
    const visitor = {
      ...event(MARROW),
      parent: async () => ({ org: MARROW, look: null }),
    };
    expect(await pages.drawnPage(visitor, page())).toBeNull();
  });

  it('is today’s when the org wears today’s, even if its file could not be read', async () => {
    const lost = vi.fn(async () => {
      throw new Error('gone');
    });
    expect(
      await pages.drawnPage(event(org('of-blood-and-bones', 'today')), lost)
    ).toBeNull();
    await expect(pages.drawnPage(event(MARROW), lost)).rejects.toThrow('gone');
  });
});
