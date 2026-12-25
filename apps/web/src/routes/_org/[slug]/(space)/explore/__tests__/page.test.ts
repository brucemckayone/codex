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
});
