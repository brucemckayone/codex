/**
 * Explore's own part of its load: which page it brings, old links sent on,
 * and never today's page with nothing in it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { drawnPage, later } = vi.hoisted(() => ({
  drawnPage: vi.fn(),
  later: vi.fn(),
}));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$lib/look/pages', () => ({ drawnPage }));
vi.mock('$lib/org-copy/place-sets', () => ({ placeSets: () => ({ later }) }));

import { load } from '../+page';

const DRAWN = { Page: {}, sheet: 'explore.css' };
const open = (address: string, data: object = {}) =>
  load({
    url: new URL(address, 'http://a.lvh.me/'),
    data: { content: { items: [], total: 0 }, notRead: false, ...data },
    parent: async () => ({ org: {}, sets: null, setsLater: null }),
  } as unknown as Parameters<typeof load>[0]);

describe('which Explore', () => {
  const assign = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    later.mockResolvedValue({
      people: { ok: true, value: [{ id: 'u1', username: 'luzura' }] },
    });
    vi.stubGlobal('location', { assign });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("hands today's page what the server read", async () => {
    drawnPage.mockResolvedValue(null);
    expect(await open('/explore?type=video')).toMatchObject({
      drawn: null,
      content: { total: 0 },
    });
    expect(assign).not.toHaveBeenCalled();
  });

  it("opens the address afresh, and never today's page with nothing read for it", async () => {
    drawnPage.mockResolvedValue(null);
    const loading = open('/explore?type=video', { notRead: true });
    const first = await Promise.race([
      loading,
      new Promise((done) => setTimeout(() => done('waits'), 20)),
    ]);
    expect(first).toBe('waits');
    expect(assign).toHaveBeenCalledWith('http://a.lvh.me/explore?type=video');
  });

  it('brings the drawn page, with nothing read for the other', async () => {
    drawnPage.mockResolvedValue(DRAWN);
    expect(await open('/explore', { notRead: true })).toMatchObject({
      drawn: DRAWN,
    });
    expect(assign).not.toHaveBeenCalled();
  });

  it("sends today's links on to the address that shows the same", async () => {
    drawnPage.mockResolvedValue(DRAWN);
    await expect(open('/explore?category=breath')).rejects.toMatchObject({
      location: '/explore?topic=breath',
    });
    expect(later).not.toHaveBeenCalled();
    await expect(open('/explore?creator=luzura')).rejects.toMatchObject({
      location: '/explore?by=u1',
    });
  });

  const VISITOR = {
    about: {},
    portals: { ok: true, value: [] },
    shelves: {
      kinds: {
        video: {
          ok: true,
          pieces: [
            {
              id: 'a',
              title: 'A film',
              contentType: 'video',
              categorySlugs: ['breath'],
              creator: { id: 'u1', name: 'Luzura' },
            },
          ],
        },
        audio: { ok: true, pieces: [] },
        written: { ok: true, pieces: [] },
      },
      topics: { ok: true, value: [{ slug: 'breath', name: 'Breath' }] },
      people: [
        { id: 'u1', name: 'Luzura', username: 'luzura', avatarUrl: null },
      ],
      access: {
        ok: true,
        value: { team: false, tierId: null, following: false, bought: [] },
      },
    },
  };

  it('brings a visitor their page, with what the title and the tags are made from', async () => {
    drawnPage.mockResolvedValue(DRAWN);
    const address = '/explore?type=video&category=breath&creator=luzura';
    expect(await open(address, { visitor: VISITOR })).toMatchObject({
      // Under the name the org's layout links a page's stylesheet by.
      drawn: DRAWN,
      visitor: VISITOR,
      content: { total: 1 },
      creator: { name: 'Luzura' },
      filters: { type: 'video', category: 'breath', q: '', page: 1 },
    });
    // Their links are kept: nobody is sent on.
    expect(
      await open('/explore?type=audio', { visitor: VISITOR })
    ).toMatchObject({
      content: { total: 0 },
      filters: { type: 'audio' },
      creator: null,
    });
  });

  it("opens the address afresh for a visitor's tab that draws today's page", async () => {
    drawnPage.mockResolvedValue(null);
    void open('/explore', { visitor: VISITOR, notRead: true });
    await new Promise((done) => setTimeout(done, 5));
    expect(assign).toHaveBeenCalledTimes(1);
  });
});
