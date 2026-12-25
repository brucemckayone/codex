/**
 * Explore's load, for a space whose look draws the page from its own sets: a
 * move does not wait for reads nobody is shown. Everybody else, and every
 * whole document, reads what it always did.
 */
import { LOOK_KEY } from '@codex/validation/pure';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { readPlace, getPublicContent, getPublicCategories, portals } =
  vi.hoisted(() => ({
    readPlace: vi.fn(),
    getPublicContent: vi.fn(),
    getPublicCategories: vi.fn(),
    portals: vi.fn(),
  }));

vi.mock('$lib/server/org-place', () => ({ readPlace }));
vi.mock('$lib/server/api', () => ({
  createServerApi: () => ({ access: { listPublishedJourneys: portals } }),
}));
vi.mock('$lib/remote/content.remote', () => ({ getPublicContent }));
vi.mock('$lib/remote/org.remote', () => ({ getPublicCreators: vi.fn() }));
vi.mock('$lib/remote/categories.remote', () => ({ getPublicCategories }));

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
    slug?: string;
  } = {}
) {
  const { move = true, look = 'drawn', inside = true, slug = SLUG } = over;
  const org = orgWith(look, slug);
  readPlace.mockResolvedValue({ org, inside });
  const { load } = await import('../+page.server');
  const setHeaders = vi.fn();
  const data = await load({
    url: new URL('http://lvh.me:3000/explore'),
    params: { slug },
    isDataRequest: move,
    parent: async () => ({ org }),
    locals: { user: { id: 'user-1' } },
    platform: {},
    cookies: {},
    setHeaders,
  } as unknown as Event);
  return { data, setHeaders };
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

  it('hands over the same fields as the whole read', async () => {
    const { data: moved } = await open();
    const { data: whole } = await open({ move: false });
    expect(Object.keys(moved as object).sort()).toEqual(
      Object.keys(whole as object).sort()
    );
  });

  it.each([
    ['a whole document', { move: false }],
    ['somebody outside', { inside: false }],
    ['a space that saved no look', { look: null }],
    ['a space that may have none', { slug: 'another-space' }],
  ])('reads as it did for %s', async (_who, over) => {
    await open(over);
    expect(reads()).toEqual([1, 1, 1]);
  });

  it('asks nothing about the place where no look can be', async () => {
    await open({ slug: 'another-space' });
    expect(readPlace).not.toHaveBeenCalled();
  });
});
