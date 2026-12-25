/**
 * For you's readers of the person's own half (Codex-4mxee.5.2), which the
 * org's sets read with since part 10.10 (the standing and the activity,
 * `./org-sets`): the visit New since counts from, the portals you are in
 * with their paths, and what opens the cards. A failed read is never an
 * empty one. For you's page itself is drawn from the sets
 * (`$lib/org-copy/views/for-you` `forYouPageOf`, tested there).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readCardAccess, readVisitSince, readYourPortals } from './for-you';

vi.mock('$lib/observability', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const ORG = { id: '11111111-1111-4111-8111-111111111111', slug: 'org' };
const NOW = new Date('2026-12-13T12:00:00.000Z');

function fakeApi() {
  return {
    account: {
      getPurchaseHistory: vi.fn(async (_params: URLSearchParams) => ({
        items: [
          { contentId: 'bought-1' },
          { contentId: null, courseId: 'course-1' },
        ],
      })),
      recordOrgVisit: vi.fn(async () => ({
        sinceAt: '2026-12-12T08:00:00.000Z',
        lastSeenAt: NOW.toISOString(),
      })),
    },
    content: {
      getPublicContent: vi.fn(async (_params: URLSearchParams) => ({
        items: [{ id: 'new-1', isFree: true, contentType: 'written' }],
        pagination: { total: 1 },
      })),
      getPublicCategories: vi.fn(async () => [
        {
          id: 'c1',
          name: 'Ritual',
          slug: 'ritual',
          description: null,
          coverImageUrl: null,
          contentCount: 4,
          icon: '🔥',
        },
      ]),
    },
    access: {
      listPiecesOpenedByPortals: vi.fn(async (_orgId: string) => ['in-1']),
      listEnrolledJourneys: vi.fn(async () => [
        { pageId: 'p1', courseId: 'c1' },
      ]),
      courseDashboard: vi.fn(
        async (_courseId: string): Promise<unknown> => null
      ),
      listPublishedJourneys: vi.fn(async () => [
        { pageId: 'portal-1', featured: true },
        { pageId: 'portal-2', featured: false },
      ]),
    },
    subscription: { getCurrent: vi.fn(async () => null) },
    org: {
      getMyMembership: vi.fn(async () => ({ role: null, status: null })),
      isFollowing: vi.fn(async () => ({ following: true })),
    },
    tiers: {
      list: vi.fn(async () => [
        { id: 't2', name: 'Pro', priceMonthly: 2000, priceAnnual: 20000 },
        { id: 't1', name: 'Circle', priceMonthly: 1000, priceAnnual: 9600 },
      ]),
    },
  };
}

type FakeApi = ReturnType<typeof fakeApi>;
let api: FakeApi;

beforeEach(() => {
  api = fakeApi();
});

describe('the visit New since counts from', () => {
  it('records the visit, and counts from the last one', async () => {
    expect(await readVisitSince(api as never, ORG.id, NOW)).toEqual({
      from: '2026-12-12T08:00:00.000Z',
      first: false,
    });
    expect(api.account.recordOrgVisit).toHaveBeenCalledWith(ORG.id);
  });

  it('with no earlier visit, counts this week', async () => {
    api.account.recordOrgVisit.mockResolvedValueOnce({
      sinceAt: null,
      lastSeenAt: NOW.toISOString(),
    } as never);
    expect(await readVisitSince(api as never, ORG.id, NOW)).toEqual({
      from: '2026-12-06T12:00:00.000Z',
      first: true,
    });
  });

  it('a failed visit is a failure, never "nothing new"', async () => {
    api.account.recordOrgVisit.mockRejectedValueOnce(new Error('identity 500'));
    await expect(readVisitSince(api as never, ORG.id, NOW)).rejects.toThrow();
  });
});

describe('the portals you are in', () => {
  it('reads them, and a failure stays a failure', async () => {
    // The fake dashboard answers null: listed, but it no longer opens.
    expect(await readYourPortals(api as never, ORG.id)).toEqual([
      { pageId: 'p1', courseId: 'c1', path: null, noPath: 'closed' },
    ]);
    api.access.listEnrolledJourneys.mockRejectedValueOnce(new Error('500'));
    await expect(readYourPortals(api as never, ORG.id)).rejects.toThrow();
  });

  // Prototype H's path card (Codex-4mxee.5): each portal's stages and next
  // practice, from its dashboard; a failed path keeps the card, without them.
  it('reads each portal’s path, and a failed path keeps its card', async () => {
    api.access.courseDashboard.mockResolvedValueOnce({
      stages: [
        {
          id: 's1',
          name: 'Arriving',
          gloss: null,
          sortOrder: 1,
          practices: [
            {
              contentId: 'x',
              slug: 'x',
              title: 'X',
              contentType: 'audio',
              durationSeconds: 60,
              thumbnailUrl: null,
              sortOrder: 0,
            },
          ],
        },
      ],
      completions: [],
    });
    const read = await readYourPortals(api as never, ORG.id);
    expect(api.access.courseDashboard).toHaveBeenCalledWith('c1');
    expect(read[0]?.path?.next?.contentId).toBe('x');

    api.access.courseDashboard.mockRejectedValueOnce(new Error('500'));
    expect(await readYourPortals(api as never, ORG.id)).toEqual([
      { pageId: 'p1', courseId: 'c1', path: null, noPath: 'failed' },
    ]);
  });

  // The shelf keeps a portal after its access ends (the enrolment stays, the
  // entitlement goes), and its dashboard then answers null: not a failure.
  it('says a portal that no longer opens is closed, never that it failed', async () => {
    api.access.courseDashboard.mockResolvedValueOnce(null as never);
    expect(await readYourPortals(api as never, ORG.id)).toEqual([
      { pageId: 'p1', courseId: 'c1', path: null, noPath: 'closed' },
    ]);
  });
});

describe('what opens the cards (Codex-4mxee.5.4)', () => {
  it('a member: their plan, and what they bought', async () => {
    api.subscription.getCurrent.mockResolvedValueOnce({
      status: 'active',
      billingInterval: 'month',
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
      tier: {
        id: 'tier-circle',
        name: 'Circle',
        priceMonthly: 1000,
        priceAnnual: 9600,
      },
    } as never);
    expect(await readCardAccess(api as never, ORG.id)).toEqual({
      team: false,
      tierId: 'tier-circle',
      following: true,
      // A bought portal counts too: its card says bought, never its price.
      bought: ['bought-1', 'course-1'],
      inPortals: ['in-1'],
    });
    expect(api.access.listPiecesOpenedByPortals).toHaveBeenCalledWith(ORG.id);
    const params = api.account.getPurchaseHistory.mock.calls[0]?.[0];
    expect(params?.get('status')).toBe('completed');
    // The cards need no plans list.
    expect(api.tiers.list).not.toHaveBeenCalled();
  });

  it('the team sees everything', async () => {
    api.org.getMyMembership.mockResolvedValueOnce({
      role: 'admin',
      status: 'active',
    } as never);
    expect((await readCardAccess(api as never, ORG.id)).team).toBe(true);
  });

  it('a failed purchases read fails the labels, never prices what was bought', async () => {
    api.account.getPurchaseHistory.mockRejectedValueOnce(new Error('500'));
    await expect(readCardAccess(api as never, ORG.id)).rejects.toThrow();
  });

  it('so does a failed read of what their portals open: never a price on what is open', async () => {
    api.access.listPiecesOpenedByPortals.mockRejectedValueOnce(
      new Error('500')
    );
    await expect(readCardAccess(api as never, ORG.id)).rejects.toThrow();
  });
});
