/**
 * Explore's load, for a space whose look draws the page from its own sets: a
 * move does not wait for reads nobody is shown. Everybody else, and every
 * whole document, reads what it always did.
 */
import { LOOK_KEY } from '@codex/validation/pure';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  readPlaceOrg,
  readForVisitor,
  readForInside,
  getPublicContent,
  getPublicCategories,
  portals,
  visitorsTopics,
} = vi.hoisted(() => ({
  visitorsTopics: vi.fn(),
  readForVisitor: vi.fn(),
  readForInside: vi.fn(() => ({ video: Promise.resolve() })),
  readPlaceOrg: vi.fn(),
  getPublicContent: vi.fn(),
  getPublicCategories: vi.fn(),
  portals: vi.fn(),
}));

vi.mock('$lib/server/org-place', () => ({ readPlaceOrg }));
vi.mock('../visitor.server', () => ({ readForVisitor }));
vi.mock('../inside.server', () => ({ readForInside }));
vi.mock('$lib/server/api', () => ({
  createServerApi: () => ({
    access: { listPublishedJourneys: portals },
    content: { getPublicContent, getPublicCategories },
    org: { getPublicCreators: vi.fn() },
  }),
}));

type Event = Parameters<typeof import('../+page.server').load>[0];

/** The one space that may choose its look. */
const SLUG = 'of-blood-and-bones';
const orgWith = (look: string | null, slug: string = SLUG) => ({
  id: 'org-1',
  slug,
  brandFineTune: look
    ? { tokenOverrides: JSON.stringify({ [LOOK_KEY]: look }) }
    : null,
});

async function open(
  over: {
    move?: boolean;
    look?: string | null;
    inside?: boolean;
    signedIn?: boolean;
    slug?: string;
    /** How the browser says it opens the page. */
    dest?: string | null;
    /** What the address asks for. */
    search?: string;
  } = {}
) {
  const {
    move = true,
    look = 'drawn',
    inside = true,
    signedIn = true,
    slug = SLUG,
    dest = 'document',
    search = '',
  } = over;
  const org = orgWith(look, slug);
  readPlaceOrg.mockResolvedValue({
    api: { content: { getPublicCategories: visitorsTopics } },
    org,
    user: signedIn ? { id: 'user-1' } : null,
  });
  const parent = vi.fn(async () => ({ org, inside }));
  const { load } = await import('../+page.server');
  const setHeaders = vi.fn();
  // As the kit does: what the load reads of the address outside `untrack`
  // makes it run again whenever that changes.
  const address = new URL(`http://lvh.me:3000/explore${search}`);
  let quiet = false;
  let follows = false;
  const data = await load({
    url: {
      get searchParams() {
        follows ||= !quiet;
        return address.searchParams;
      },
    },
    untrack: <T>(read: () => T): T => {
      quiet = true;
      try {
        return read();
      } finally {
        quiet = false;
      }
    },
    params: { slug },
    isDataRequest: move,
    request: new Request('http://lvh.me:3000/explore', {
      headers: dest ? { 'sec-fetch-dest': dest } : {},
    }),
    parent,
    locals: { user: { id: 'user-1' } },
    platform: {},
    cookies: {},
    setHeaders,
  } as unknown as Event);
  return { data, setHeaders, parent, follows };
}

const reads = () =>
  [getPublicContent, getPublicCategories, portals].map(
    (read) => read.mock.calls.length
  );

describe('Explore, moved to in a space with the drawn look', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getPublicContent.mockResolvedValue({ items: [], pagination: { total: 0 } });
    getPublicCategories.mockResolvedValue([]);
    portals.mockResolvedValue([]);
    readForVisitor.mockResolvedValue({
      shelves: {
        topics: { ok: true, value: [{ name: 'Healing', slug: 'healing' }] },
      },
    });
  });

  it.each([
    { move: true, signedIn: false },
    { move: false, signedIn: false },
    { move: false, signedIn: true },
  ])('reads all there is, once, for somebody who has not joined: %o', async ({
    move,
    signedIn,
  }) => {
    const { data } = await open({ inside: false, move, signedIn });
    expect(readForVisitor).toHaveBeenCalledTimes(1);
    expect(reads()).toEqual([0, 0, 0]);
    // Only a move can find itself in a tab that still draws today's page.
    expect(data).toMatchObject({
      notRead: move,
      categoryOptions: [{ name: 'Healing', slug: 'healing' }],
    });
  });

  it('says what a link to the topic it was opened at shows, on a whole document only', async () => {
    const share = { url: 'https://c.test/a.jpg', width: 1, height: 1, alt: '' };
    visitorsTopics.mockResolvedValue([
      { id: 't1', name: 'Healing', slug: 'healing', share },
    ]);
    const visit = { inside: false, signedIn: false };
    const at = { ...visit, search: '?category=healing' };

    const whole = await open({ ...at, move: false });
    expect(whole.data).toMatchObject({ topic: { slug: 'healing', share } });
    // Another topic chosen on the page must not ask the server again.
    expect(whole.follows).toBe(false);

    visitorsTopics.mockClear();
    expect((await open(at)).data).toMatchObject({ topic: null });
    expect((await open({ ...visit, move: false })).data).toMatchObject({
      topic: null,
    });
    expect(visitorsTopics).not.toHaveBeenCalled();
  });

  it('a topic that could not be read leaves the page as it is', async () => {
    visitorsTopics.mockRejectedValue(new Error('down'));
    const { data } = await open({
      inside: false,
      signedIn: false,
      move: false,
      search: '?category=healing',
    });
    expect(data).toMatchObject({ topic: null, notRead: false });
  });

  it('asks nothing about somebody signed in on a move, inside or not: their browser knows', async () => {
    const { data, parent } = await open({ inside: false });
    // The frame's own answer would run the whole frame again.
    expect(parent).not.toHaveBeenCalled();
    expect(readForVisitor).not.toHaveBeenCalled();
    expect(reads()).toEqual([0, 0, 0]);
    expect(data).toMatchObject({ notRead: true, visitor: null });
  });

  it('never reads a visitor their list where no look is saved', async () => {
    await open({ inside: false, look: null });
    expect(readForVisitor).not.toHaveBeenCalled();
    expect(reads()).toEqual([1, 1, 1]);
  });

  it('reads none of the lists for somebody inside, and is never shared', async () => {
    const { data, setHeaders } = await open();
    expect(reads()).toEqual([0, 0, 0]);
    expect(data).toMatchObject({
      content: { items: [], total: 0 },
      notRead: true,
    });
    expect(setHeaders).toHaveBeenCalledTimes(1);
  });

  it('hands each part on by itself on a whole document, and waits for none', async () => {
    const { data, setHeaders } = await open({ move: false });
    expect(reads()).toEqual([0, 0, 0]);
    expect(readForInside).toHaveBeenCalledTimes(1);
    expect(data).toMatchObject({ first: { video: expect.any(Promise) } });
    // A whole document never says so: the page would open itself over and over.
    expect(data).toMatchObject({ notRead: false });
    expect(setHeaders).toHaveBeenCalledTimes(1);
  });

  it('hands over the same fields as the whole read', async () => {
    const { data: moved } = await open();
    const { data: whole } = await open({ move: false, dest: 'iframe' });
    expect(Object.keys(moved as object).sort()).toEqual(
      Object.keys(whole as object).sort()
    );
  });

  it.each([
    ['the brand page, which opens it in a frame', 'iframe'],
    ['a browser that does not say how', null],
  ])("brings %s today's lists beside its own, and waits for neither", async (_who, dest) => {
    let land = (_: unknown) => {};
    getPublicContent.mockReturnValue(
      new Promise((done) => {
        land = done;
      })
    );
    const { data } = await open({ move: false, dest });
    expect(reads()).toEqual([1, 1, 0]);
    expect(data).toMatchObject({
      first: { video: expect.any(Promise) },
      content: { items: [], total: 0 },
    });
    land({ items: [{ id: 'p1' }], pagination: { total: 1 } });
    const { today } = data as { today: Promise<unknown> };
    expect(await today).toMatchObject({ content: { total: 1 } });
  });

  it("is a whole page to a browser that does not say, though today's list fails", async () => {
    getPublicContent.mockRejectedValue(new Error('timed out'));
    const { data } = await open({ move: false, dest: null });
    expect(data).toMatchObject({ first: { video: expect.any(Promise) } });
    expect(await (data as { today: Promise<unknown> }).today).toBeNull();
    // It is still the whole page of a space whose look draws nothing.
    await expect(open({ move: false, look: null })).rejects.toThrow(
      'timed out'
    );
  });

  it.each([
    ['a space that saved no look', { look: null }],
    ['a space that may have none', { slug: 'another-space' }],
  ])('reads as it did for %s', async (_who, over) => {
    await open(over);
    expect(reads()).toEqual([1, 1, 1]);
  });

  it('asks nothing about the place where no look can be', async () => {
    await open({ slug: 'another-space' });
    expect(readPlaceOrg).not.toHaveBeenCalled();
  });
});
