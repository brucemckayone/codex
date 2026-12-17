/**
 * The org's address — server load (Org Home epics 5 and 12).
 *
 * Locks the branch: someone inside (follows, bought or a member: the layout's
 * `inside`) gets For you; everyone else gets the Front (Codex-4mxee.12.1).
 * The branch comes BEFORE any read, so neither page pays for the other's
 * reads, and an unknown slug fans out to nothing. What the Front itself
 * reads, awaits and streams is `$lib/server/front`'s, tested there.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

// For you's reads and the Front's: one module each, so "started none of
// them" is one spy. The server API they are handed is a stub.
const { loadForYouMock, loadFrontMock, createServerApiMock } = vi.hoisted(
  () => ({
    loadForYouMock: vi.fn(),
    loadFrontMock: vi.fn(),
    createServerApiMock: vi.fn(() => ({})),
  })
);
vi.mock('$lib/server/for-you', () => ({ loadForYou: loadForYouMock }));
vi.mock('$lib/server/front', () => ({ loadFront: loadFrontMock }));
vi.mock('$lib/server/api', () => ({ createServerApi: createServerApiMock }));

// Derived from the real shared presets rather than hand-typed, so changing a
// preset can fail this test.
vi.mock('$lib/server/cache', async () => {
  const { CACHE_PRESETS } = await import('@codex/constants');
  return {
    CACHE_HEADERS: {
      PRIVATE: { 'Cache-Control': CACHE_PRESETS.private },
      DYNAMIC_PUBLIC: { 'Cache-Control': CACHE_PRESETS.public },
    },
  };
});

type LoadInput = Parameters<typeof import('../+page.server').load>[0];

const ORG_ID = 'org-1';
const ORG_SLUG = 'bruce-studio';

const baseInput = (inside = false): LoadInput =>
  ({
    params: { slug: ORG_SLUG },
    parent: async () => ({ org: { id: ORG_ID, slug: ORG_SLUG }, inside }),
    setHeaders: vi.fn(),
    depends: vi.fn(),
    locals: { user: inside ? { id: 'user-1' } : null },
    platform: { env: {} },
    cookies: {},
    url: new URL('http://bruce-studio.lvh.me:3000/'),
  }) as unknown as LoadInput;

const FOR_YOU = { yours: 'stub' };
const FRONT = { pieces: [], portals: [] };

beforeEach(() => {
  vi.clearAllMocks();
  loadForYouMock.mockResolvedValue(FOR_YOU);
  loadFrontMock.mockResolvedValue(FRONT);
});

describe('org address +page.server.ts — For you or the Front', () => {
  it('serves For you to someone inside, and none of the Front’s reads', async () => {
    const { load } = await import('../+page.server');
    const result = await load(baseInput(true));

    expect(result).toMatchObject({ view: 'for-you', ...FOR_YOU });
    expect(loadForYouMock).toHaveBeenCalledWith(
      expect.objectContaining({ org: { id: ORG_ID, slug: ORG_SLUG } })
    );
    expect(loadFrontMock).not.toHaveBeenCalled();
  });

  it('serves the Front to everyone else, and none of For you’s reads', async () => {
    const input = baseInput(false);
    const { load } = await import('../+page.server');
    const result = await load(input);

    expect(result).toMatchObject({ view: 'front', ...FRONT });
    expect(loadFrontMock).toHaveBeenCalledWith(
      expect.objectContaining({
        platform: input.platform,
        org: expect.objectContaining({ id: ORG_ID, slug: ORG_SLUG }),
      })
    );
    expect(loadForYouMock).not.toHaveBeenCalled();
  });

  // Codex-4mxee.13.1: a Front read that falls back to an empty value marks
  // the request, so the edge keeps no copy of a page that is not whole.
  it("marks the request when one of the Front's reads fails", async () => {
    const input = baseInput(false);
    loadFrontMock.mockImplementation(
      async ({ onFail }: { onFail?: (part: string) => void }) => {
        onFail?.('topics');
        return FRONT;
      }
    );
    const { load } = await import('../+page.server');
    await load(input);

    expect(input.locals.notKept).toEqual(['topics']);
  });

  it.each([
    ['For you', true],
    ['the Front', false],
  ])('sends %s private: a kept copy is the edge step’s, never the page’s header', async (_, inside) => {
    const input = baseInput(inside);
    const { load } = await import('../+page.server');
    await load(input);

    expect(input.setHeaders).toHaveBeenCalledWith(
      expect.objectContaining({
        'Cache-Control': expect.stringContaining('private'),
      })
    );
  });
});

describe('org address +page.server.ts — an unknown slug costs nothing', () => {
  it('reads nothing when parent() rejects with the layout 404', async () => {
    const input = baseInput();
    const notFound = Object.assign(new Error('Not found'), { status: 404 });
    (input as { parent: () => Promise<unknown> }).parent = async () => {
      throw notFound;
    };

    const { load } = await import('../+page.server');
    await expect(load(input)).rejects.toBe(notFound);

    expect(loadFrontMock).not.toHaveBeenCalled();
    expect(loadForYouMock).not.toHaveBeenCalled();
    expect(input.setHeaders).not.toHaveBeenCalled();
  });
});
