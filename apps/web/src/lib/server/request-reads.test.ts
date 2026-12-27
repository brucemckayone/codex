// @vitest-environment node
/**
 * One read per request for each viewer fact (Codex-4mxee.10.8). The last case
 * drives the REAL readers: the frame's inside gate and a place's card access,
 * in one request, against a fake api that only counts.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('$lib/observability', () => ({ logger: { warn: vi.fn() } }));

import type { createServerApi } from './api';
import { readCardAccess, readViewer } from './for-you';
import { readTopics } from './kind-view';
import { memoiseViewerReads } from './request-reads';
import { readViewerInside } from './viewer-inside';

type Api = ReturnType<typeof createServerApi>;
const ORG = '0b8f3c2e-5a4d-4e1f-9c7b-2d6a8e9f1a3b';

function countingApi({ failFollowing = false } = {}) {
  const api = {
    org: {
      getPublicInfo: vi.fn(async (slug: string) => ({ id: ORG, slug })),
      isFollowing: vi.fn(async () => {
        if (failFollowing) throw new Error('429');
        return { following: true };
      }),
      getMyMembership: vi.fn(async () => ({
        role: 'owner',
        status: 'active',
        joinedAt: null,
        pendingOwnershipOffer: null,
      })),
      getBySlug: vi.fn(),
      getPublicCreators: vi.fn(async () => ({ items: [] })),
    },
    access: {
      getUserLibrary: vi.fn(async () => ({
        items: [],
        pagination: { page: 1, limit: 1, total: 0, totalPages: 0 },
      })),
      listPiecesOpenedByPortals: vi.fn(async () => []),
      listPublishedJourneys: vi.fn(async () => []),
    },
    subscription: {
      getCurrent: vi.fn(async () => null),
      listMyCourseSubscriptions: vi.fn(async () => ({
        items: [],
        pagination: { page: 1, limit: 1, total: 0, totalPages: 0 },
      })),
    },
    tiers: { list: vi.fn(async () => []) },
    content: {
      getPublicCategories: vi.fn(async () => []),
      getPublicContent: vi.fn(),
      browse: vi.fn(),
    },
    account: {
      getPurchaseHistory: vi.fn(async (_params?: URLSearchParams) => ({
        items: [],
      })),
      recordOrgVisit: vi.fn(),
    },
  };
  return { fake: api, api: api as unknown as Api };
}

const locals = () => ({ user: { id: 'u1' } }) as unknown as App.Locals;

describe('memoiseViewerReads', () => {
  it('asks for one page of the list, and for the portals, once a request, and for another page again', async () => {
    const { fake, api } = countingApi();
    const request = locals();
    const frame = memoiseViewerReads(api, request);
    const page = memoiseViewerReads(api, request);
    const ask = (n: number) =>
      new URLSearchParams({ orgId: ORG, page: `${n}` });
    await Promise.all([
      frame.content.getPublicContent(ask(1)),
      page.content.getPublicContent(ask(1)),
      page.content.getPublicContent(ask(2)),
      frame.access.listPublishedJourneys(ORG, { limit: 48 }),
      page.access.listPublishedJourneys(ORG, { limit: 48 }),
      page.access.listPublishedJourneys(ORG, { limit: 3 }),
    ]);
    expect(fake.content.getPublicContent).toHaveBeenCalledTimes(2);
    expect(fake.access.listPublishedJourneys).toHaveBeenCalledTimes(2);
  });

  it('sends a read once per request, and every caller shares its answer', async () => {
    const { fake, api } = countingApi();
    const request = locals();
    const a = memoiseViewerReads(api, request);
    const b = memoiseViewerReads(api, request);

    const [x, y] = await Promise.all([
      a.org.isFollowing(ORG),
      b.org.isFollowing(ORG),
    ]);

    expect(fake.org.isFollowing).toHaveBeenCalledTimes(1);
    expect(x).toBe(y);
  });

  it('never shares between requests', async () => {
    const { fake, api } = countingApi();

    await memoiseViewerReads(api, locals()).org.isFollowing(ORG);
    await memoiseViewerReads(api, locals()).org.isFollowing(ORG);

    expect(fake.org.isFollowing).toHaveBeenCalledTimes(2);
  });

  it('keys on the argument: a different question is a different read', async () => {
    const { fake, api } = countingApi();
    const m = memoiseViewerReads(api, locals());

    await m.access.getUserLibrary(new URLSearchParams({ limit: '1' }));
    await m.access.getUserLibrary(new URLSearchParams({ limit: '1' }));
    await m.access.getUserLibrary(new URLSearchParams({ limit: '100' }));
    await m.org.isFollowing('another-org');
    await m.org.isFollowing(ORG);

    expect(fake.access.getUserLibrary).toHaveBeenCalledTimes(2);
    expect(fake.org.isFollowing).toHaveBeenCalledTimes(2);
  });

  it('shares a failure too: one refused read, seen by every caller', async () => {
    const { fake, api } = countingApi({ failFollowing: true });
    const m = memoiseViewerReads(api, locals());

    await expect(m.org.isFollowing(ORG)).rejects.toThrow('429');
    await expect(m.org.isFollowing(ORG)).rejects.toThrow('429');
    expect(fake.org.isFollowing).toHaveBeenCalledTimes(1);
  });

  it('a read the api lacks rejects, it never throws where it is called', async () => {
    const m = memoiseViewerReads({} as unknown as Api, locals());
    const read = m.org.getPublicInfo('an-org');
    await expect(read).rejects.toBeInstanceOf(TypeError);
  });

  it('leaves every other read as it was', () => {
    const { fake, api } = countingApi();
    const m = memoiseViewerReads(api, locals());
    expect(m.org.getBySlug).toBe(fake.org.getBySlug);
    expect(m.account.recordOrgVisit).toBe(fake.account.recordOrgVisit);
    expect(m.content.browse).toBe(fake.content.browse);
  });

  // Codex-4mxee.10.18 step 10: a piece's maker line and the sets read the same
  // page of the org's people.
  it("the org's people are read once per slug and query", async () => {
    const { fake, api } = countingApi();
    const m = memoiseViewerReads(api, locals());
    const page = () => new URLSearchParams({ limit: '100' });
    await Promise.all([
      m.org.getPublicCreators('obb', page()),
      m.org.getPublicCreators('obb', page()),
    ]);
    expect(fake.org.getPublicCreators).toHaveBeenCalledTimes(1);
    await m.org.getPublicCreators('obb', new URLSearchParams({ limit: '20' }));
    await m.org.getPublicCreators('another', page());
    expect(fake.org.getPublicCreators).toHaveBeenCalledTimes(3);
  });

  // Codex-4mxee.10.18 step 10: a piece names its topic from the org's topics,
  // and the org layout's sets read them too, on the same request.
  it("the org's topics are read once: the piece's and the sets' share it", async () => {
    const { fake, api } = countingApi();
    const request = locals();
    const [piece, sets] = await Promise.all([
      readTopics(memoiseViewerReads(api, request), ORG),
      readTopics(memoiseViewerReads(api, request), ORG),
    ]);
    expect(fake.content.getPublicCategories).toHaveBeenCalledTimes(1);
    expect(piece).toEqual(sets);
    await readTopics(memoiseViewerReads(api, request), 'another-org');
    expect(fake.content.getPublicCategories).toHaveBeenCalledTimes(2);
  });
});

describe('one request: the frame and a place ask once', () => {
  it('the inside gate, the card access and the welcome share following, membership, tiers and purchases', async () => {
    const { fake, api } = countingApi();
    const request = locals();
    // The org layout and the place each make their own api, as the loads do.
    const frame = memoiseViewerReads(api, request);
    const place = memoiseViewerReads(api, request);

    await Promise.all([
      readViewerInside(frame, ORG, { id: 'u1' }),
      // each place asks the gate again (org-place.ts readPlaceOrg)
      readViewerInside(place, ORG, { id: 'u1' }),
      frame.tiers.list(ORG),
      readCardAccess(place, ORG),
      readCardAccess(frame, ORG),
      readViewer(place, ORG),
    ]);

    expect(fake.access.listPiecesOpenedByPortals).toHaveBeenCalledTimes(1);

    expect(fake.org.isFollowing).toHaveBeenCalledTimes(1);
    expect(fake.org.getMyMembership).toHaveBeenCalledTimes(1);
    expect(fake.tiers.list).toHaveBeenCalledTimes(1);
    expect(fake.subscription.getCurrent).toHaveBeenCalledTimes(1);
    expect(fake.subscription.listMyCourseSubscriptions).toHaveBeenCalledTimes(
      1
    );
    // Two questions, each asked once: the gate's (this org's, completed, one
    // row; Codex-4mxee.14) and the cards' (everything bought, any org's).
    const asked = fake.account.getPurchaseHistory.mock.calls.map((call) =>
      String(call[0])
    );
    expect(asked).toHaveLength(2);
    expect(new Set(asked).size).toBe(2);
    expect(asked).toContain(
      new URLSearchParams({
        organizationId: ORG,
        status: 'completed',
        limit: '1',
      }).toString()
    );
  });
});
