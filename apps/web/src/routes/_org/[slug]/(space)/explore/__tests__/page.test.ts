/**
 * Explore's own part of its load: which page it brings, old links sent on,
 * and never today's page with nothing in it.
 */
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

const { drawnPage, later, readVisitorNow } = vi.hoisted(() => ({
  readVisitorNow: vi.fn(),
  drawnPage: vi.fn(),
  later: vi.fn(),
}));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('../visitor.remote', () => ({ readVisitorNow }));
vi.mock('$lib/look/pages', () => ({ drawnPage }));
vi.mock('$lib/org-copy/place-sets', () => ({ placeSets: () => ({ later }) }));

import { load } from '../+page';

const DRAWN = { Page: {}, sheet: 'explore.css' };
const ORG = { id: 'org-1', slug: 'of-blood-and-bones' };
const open = (address: string, data: object = {}, inside = true) =>
  load({
    url: new URL(address, 'http://a.lvh.me/'),
    data: { content: { items: [], total: 0 }, notRead: false, ...data },
    parent: async () => ({ org: ORG, inside, sets: null, setsLater: null }),
  } as unknown as Parameters<typeof load>[0]);

describe('which Explore', () => {
  const assign = vi.fn();
  // What a visitor's page brings, read once on nobody's clock: a busy machine
  // took longer over it than the time one test is given.
  beforeAll(async () => {
    await import('$lib/look/drawn/explore/visitor');
    await import('../visitor.remote');
  }, 60_000);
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

  it("draws today's page from the lists beside the drawn one's, when the brand page tries it on", async () => {
    drawnPage.mockResolvedValue(null);
    const today = Promise.resolve({ content: { items: [], total: 7 } });
    expect(await open('/explore', { today })).toMatchObject({
      shows: 'today',
      content: { total: 7 },
    });
    // Could not be read, and it is the page to draw: that is said.
    await expect(
      open('/explore', { today: Promise.resolve(null) })
    ).rejects.toMatchObject({ status: 503 });
    drawnPage.mockResolvedValue(DRAWN);
    expect(
      await open('/explore', { today: Promise.resolve(null) })
    ).toMatchObject({ shows: 'inside' });
  });

  it("says that nothing was read for today's page, and goes nowhere by itself: a link passed over runs it too", async () => {
    drawnPage.mockResolvedValue(null);
    expect(await open('/explore?type=video', { notRead: true })).toMatchObject({
      drawn: null,
      visitor: null,
      notRead: true,
    });
    expect(assign).not.toHaveBeenCalled();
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

  it('asks for the same itself for somebody signed in and not joined, on a move', async () => {
    drawnPage.mockResolvedValue(DRAWN);
    readVisitorNow.mockResolvedValue(VISITOR);
    const moved = { notRead: true, visitor: null };
    expect(await open('/explore?category=breath', moved, false)).toMatchObject({
      shows: 'visitor',
      visitor: VISITOR,
      content: { total: 1 },
      filters: { category: 'breath' },
    });
    expect(readVisitorNow).toHaveBeenCalledExactlyOnceWith(ORG);
    // Nobody inside, and no whole document, asks for it.
    readVisitorNow.mockClear();
    expect(await open('/explore', moved)).toMatchObject({ shows: 'inside' });
    await open('/explore', { visitor: null }, false);
    expect(readVisitorNow).not.toHaveBeenCalled();
  });

  it('opens the address afresh when that could not be asked', async () => {
    drawnPage.mockResolvedValue(DRAWN);
    readVisitorNow.mockRejectedValue(new Error('offline'));
    expect(
      await open('/explore', { notRead: true, visitor: null }, false)
    ).toMatchObject({ shows: 'today', drawn: null, notRead: true });
  });

  it("says the same to a visitor's tab that draws today's page", async () => {
    drawnPage.mockResolvedValue(null);
    expect(
      await open('/explore', { visitor: VISITOR, notRead: true })
    ).toMatchObject({ drawn: null, visitor: null, notRead: true });
    expect(assign).not.toHaveBeenCalled();
  });
});
