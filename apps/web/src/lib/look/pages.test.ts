import { LOOK_KEY } from '@codex/validation/pure';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { read, part } = vi.hoisted(() => {
  const read = { parts: [] as string[] };
  return {
    read,
    part: (name: string, module: object) => () => {
      read.parts.push(name);
      return module;
    },
  };
});
vi.mock('$app/environment', () => ({ browser: false, dev: true }));
vi.mock('./drawn/fonts', part('fonts', { FONTS: 'f' }));
vi.mock('./drawn/sheets', part('sheets', { FONTS: 'f', SHEETS: ['s'] }));
vi.mock('./drawn/lands', part('lands', { landOf: () => 'sea' }));
vi.mock('./drawn/frame/Start.svelte', part('start', { default: 'Start' }));
vi.mock('./drawn/frame/End.svelte', part('end', { default: 'End' }));
vi.mock('./drawn/frame/ripple', part('ripple', { ripple: {} }));

type Pages = typeof import('./pages');
let pages: Pages;
beforeEach(async () => {
  vi.resetModules();
  read.parts = [];
  pages = await import('./pages');
});

const org = (slug: string, look?: string) => ({
  slug,
  brandFineTune: {
    tokenOverrides: look ? JSON.stringify({ [LOOK_KEY]: look }) : null,
  },
});
const MARROW = org('of-blood-and-bones', 'drawn');
const OTHERS = [
  org('studio-alpha'),
  org('studio-alpha', 'drawn'),
  org('of-blood-and-bones', 'today'),
];
const HOME = '/_org/[slug]/(space)';
const SALES = '/_org/[slug]/(space)/journeys/[journeySlug]';
const at = (id: string) => ({ depends: vi.fn(), route: { id } });

describe('the frame', () => {
  it('is nothing for a space without the look, nor for one that may not have it', async () => {
    for (const other of OTHERS) {
      expect(await pages.lookHere(at(HOME), other, true)).toBeNull();
      expect(await pages.lookHere(at(SALES), other, false)).toBeNull();
    }
    expect(read.parts).toEqual([]);
  });

  it('is nothing in the studio, nor in its previews of today’s public pages', async () => {
    for (const id of [
      '/_org/[slug]/studio',
      '/_org/[slug]/studio/content/[id]',
      '/_org/[slug]/(space)/brand-preview/front',
    ]) {
      expect(await pages.lookHere(at(id), MARROW, true)).toBeNull();
    }
    expect(read.parts).toEqual([]);
  });

  it('is whole for somebody inside, read once, the same object at every move', async () => {
    const first = await pages.lookHere(at(HOME), MARROW, true);
    expect(first).toMatchObject({ Start: 'Start', End: 'End', sheets: ['s'] });
    expect(
      await pages.lookHere(at('/_org/[slug]/(space)/new'), MARROW, true)
    ).toBe(first);
    expect([...read.parts].sort()).toEqual(
      ['end', 'lands', 'ripple', 'sheets', 'start'].sort()
    );
  });

  it('is the typeface alone for a visitor, on a page drawn for visitors', async () => {
    const look = await pages.lookHere(at(SALES), MARROW, false);
    expect(look).toEqual({ fonts: 'f' });
    expect(read.parts).toEqual(['fonts']);
  });

  it('leaves a visitor today’s page and the org’s brand everywhere else', async () => {
    for (const id of [
      HOME,
      '/_org/[slug]/(space)/explore',
      '/_org/[slug]/(space)/pricing',
      '/_org/[slug]/(space)/content/[contentSlug]',
      '/_org/[slug]/(space)/journeys/[journeySlug]/checkout',
    ]) {
      expect(await pages.lookHere(at(id), MARROW, false)).toBeNull();
    }
    expect(read.parts).toEqual([]);
  });

  it('is asked again when a look is tried on', async () => {
    const event = at(HOME);
    await pages.lookHere(event, MARROW, true);
    const { LOOK_PREVIEW } = await import('./preview');
    expect(event.depends).toHaveBeenCalledWith(LOOK_PREVIEW);
  });
});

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
