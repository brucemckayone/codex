/**
 * Watch, Listen and Read's reads (Codex-4mxee.6.1): a visitor is sent to
 * Explore with the same kind; someone inside gets the kind's whole list in
 * the public list's own pages (never a read per topic), its topics, and
 * what opens the cards. A failed read is never an empty one. Browse opens
 * the last kind, or the first that has pieces.
 */
import { isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  browseTarget,
  KIND_READ_CAP,
  LAST_KIND_COOKIE,
  loadKindView,
} from './kind-view';

vi.mock('$lib/observability', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const ORG = { id: '11111111-1111-4111-8111-111111111111', slug: 'org' };

function row(i: number) {
  return {
    id: `p${i}`,
    slug: `p${i}`,
    title: `Piece ${i}`,
    contentType: 'video',
    thumbnailUrl: null,
    mediaItem: {
      durationSeconds: 600,
      thumbnailUrl: null,
      hlsPreviewUrl: null,
    },
    publishedAt: '2026-12-01T00:00:00.000Z',
    featured: false,
    categorySlugs: ['ritual'],
    organization: { id: ORG.id, name: 'Org', slug: ORG.slug },
    creator: { id: 'c1', name: 'Ada' },
    description: 'A long description the page never needs.',
    isFree: true,
    includedInTierIds: [],
  };
}

function fakeApi(total: number) {
  return {
    content: {
      getPublicContent: vi.fn(async (params: URLSearchParams) => {
        const page = Number(params.get('page'));
        const limit = Number(params.get('limit'));
        const from = (page - 1) * limit;
        const count = Math.max(0, Math.min(limit, total - from));
        return {
          items: Array.from({ length: count }, (_, i) => row(from + i)),
          pagination: { total },
        };
      }),
      getPublicCategories: vi.fn(async () => [
        {
          id: 't1',
          name: 'Ritual',
          slug: 'ritual',
          description: null,
          icon: null,
          sortOrder: 0,
          coverImageUrl: null,
          contentCount: total,
        },
      ]),
    },
    account: { getPurchaseHistory: vi.fn(async () => ({ items: [] })) },
    subscription: { getCurrent: vi.fn(async () => null) },
    org: {
      getMyMembership: vi.fn(async () => ({ role: null, status: null })),
      isFollowing: vi.fn(async () => ({ following: true })),
      getPublicStats: vi.fn(async () => ({
        content: { total: 3, video: 0, audio: 2, written: 1 },
      })),
    },
    tiers: { list: vi.fn(async () => []) },
  };
}

let cookies: { get: ReturnType<typeof vi.fn>; set: ReturnType<typeof vi.fn> };
beforeEach(() => {
  cookies = { get: vi.fn(() => undefined), set: vi.fn() };
});

const load = (api: ReturnType<typeof fakeApi>, kind: string, inside = true) =>
  loadKindView({
    api: api as never,
    org: ORG,
    kind,
    inside,
    cookies: cookies as never,
    url: new URL('https://org.revelations.studio/watch'),
  });

async function redirectOf(run: () => Promise<unknown>) {
  try {
    await run();
  } catch (error) {
    if (isRedirect(error))
      return { status: error.status, location: error.location };
    throw error;
  }
  return null;
}

describe('a kind view, for a visitor', () => {
  it('sends them to Explore with the same kind, and reads nothing', async () => {
    const api = fakeApi(10);
    expect(await redirectOf(() => load(api, 'watch', false))).toEqual({
      status: 303,
      location: '/explore?type=video',
    });
    expect(await redirectOf(() => load(api, 'listen', false))).toMatchObject({
      location: '/explore?type=audio',
    });
    expect(await redirectOf(() => load(api, 'read', false))).toMatchObject({
      location: '/explore?type=written',
    });
    expect(api.content.getPublicContent).not.toHaveBeenCalled();
  });
});

describe('a kind view, for someone inside', () => {
  it('reads the kind in the public list’s pages: one read for a small kind', async () => {
    const api = fakeApi(12);
    const data = await load(api, 'watch');
    expect(api.content.getPublicContent).toHaveBeenCalledTimes(1);
    const [params] = api.content.getPublicContent.mock.calls[0];
    expect(Object.fromEntries(params.entries())).toMatchObject({
      orgId: ORG.id,
      contentType: 'video',
      sort: 'newest',
      limit: '50',
      page: '1',
    });
    expect(data.read).toMatchObject({ ok: true, total: 12, capped: false });
  });

  it('reads 200+ pieces in pages, never one read per topic, and keeps only what the page needs', async () => {
    const api = fakeApi(210);
    const data = await load(api, 'watch');
    expect(api.content.getPublicContent).toHaveBeenCalledTimes(5);
    expect(api.content.getPublicCategories).toHaveBeenCalledTimes(1);
    if (!data.read.ok) throw new Error('expected a read');
    expect(data.read.pieces).toHaveLength(210);
    expect(Object.keys(data.read.pieces[0])).not.toContain('description');
  });

  it('stops at its cap and says so', async () => {
    const api = fakeApi(KIND_READ_CAP + 40);
    const data = await load(api, 'watch');
    if (!data.read.ok) throw new Error('expected a read');
    expect(data.read.pieces).toHaveLength(KIND_READ_CAP);
    expect(data.read.capped).toBe(true);
  });

  it('a failed list is a failure, never an empty kind', async () => {
    const api = fakeApi(10);
    api.content.getPublicContent.mockRejectedValueOnce(new Error('down'));
    const data = await load(api, 'watch');
    expect(data.read).toEqual({ ok: false });
  });

  it('remembers the kind, for Browse', async () => {
    await load(fakeApi(3), 'listen');
    expect(cookies.set).toHaveBeenCalledWith(
      LAST_KIND_COOKIE,
      'listen',
      expect.objectContaining({ path: '/', httpOnly: true })
    );
  });

  it('reads what opens the cards beside the list', async () => {
    const data = await load(fakeApi(3), 'watch');
    expect(data.access).toEqual({
      ok: true,
      value: { team: false, tierId: null, following: true, bought: [] },
    });
  });
});

describe('Browse', () => {
  const target = (
    api: ReturnType<typeof fakeApi>,
    inside: boolean,
    lastKind?: string
  ) => browseTarget({ api: api as never, org: ORG, inside, lastKind });

  it('is Explore for a visitor', async () => {
    expect(await target(fakeApi(0), false)).toBe('/explore');
  });

  it('opens the last kind while it has pieces, else the first kind that has any', async () => {
    const api = fakeApi(0);
    expect(await target(api, true, 'read')).toBe('/read');
    // No video at all: past Watch to Listen.
    expect(await target(api, true, 'watch')).toBe('/listen');
    expect(await target(api, true)).toBe('/listen');
  });

  it('with the counts unread, opens the last kind or Watch', async () => {
    const api = fakeApi(0);
    api.org.getPublicStats.mockRejectedValue(new Error('down'));
    expect(await target(api, true, 'read')).toBe('/read');
    expect(await target(api, true)).toBe('/watch');
  });
});
