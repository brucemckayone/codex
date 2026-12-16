/**
 * For you's reads (Codex-4mxee.5.2): the person's own half. Each part is its
 * own streamed read, so the first paint waits for none, and a failed read
 * answers `{ ok: false }`, never an empty list.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadForYou } from './for-you';

vi.mock('$lib/observability', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const ORG = { id: '11111111-1111-4111-8111-111111111111', slug: 'org' };
const NOW = new Date('2026-12-13T12:00:00.000Z');

function libraryRow(id: string, updatedAt: string) {
  return {
    content: {
      id,
      title: id,
      slug: id,
      organizationSlug: ORG.slug,
      thumbnailUrl: null,
      contentType: 'video',
      durationSeconds: 600,
    },
    progress: {
      positionSeconds: 60,
      durationSeconds: 600,
      completed: false,
      percentComplete: 10,
      updatedAt,
      practiceCompletedAt: null,
      dismissedAt: null,
    },
    accessType: 'purchased',
    purchase: null,
  };
}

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
      getUserLibrary: vi.fn(async (_params: URLSearchParams) => ({
        items: [
          libraryRow('a', '2026-12-12T08:00:00.000Z'),
          libraryRow('b', '2026-12-13T08:00:00.000Z'),
        ],
        pagination: { total: 2 },
      })),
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
let cookies: { get: ReturnType<typeof vi.fn>; set: ReturnType<typeof vi.fn> };

const load = () =>
  loadForYou({
    api: api as never,
    org: ORG,
    cookies: cookies as never,
    url: new URL('https://org.revelations.studio/'),
    now: NOW,
  });

/** The public-list reads, by their params. */
const publicReads = () =>
  api.content.getPublicContent.mock.calls.map(([p]) =>
    Object.fromEntries(p.entries())
  );

beforeEach(() => {
  api = fakeApi();
  cookies = { get: vi.fn(() => undefined), set: vi.fn() };
});

describe('For you: the visit and New since', () => {
  it('records the visit when For you loads', async () => {
    const data = await load();
    await data.yours.newSince;

    expect(api.account.recordOrgVisit).toHaveBeenCalledWith(ORG.id);
  });

  it('reads New since from the last visit, strictly after it', async () => {
    const data = await load();
    const read = await data.yours.newSince;

    expect(publicReads()).toContainEqual(
      expect.objectContaining({
        orgId: ORG.id,
        publishedAfter: '2026-12-12T08:00:00.000Z',
        sort: 'newest',
      })
    );
    expect(read).toEqual({
      ok: true,
      value: expect.objectContaining({
        from: '2026-12-12T08:00:00.000Z',
        first: false,
        total: 1,
      }),
    });
  });

  it('with no earlier visit, reads this week', async () => {
    api.account.recordOrgVisit.mockResolvedValueOnce({
      sinceAt: null,
      lastSeenAt: NOW.toISOString(),
    } as never);
    const read = await (await load()).yours.newSince;

    expect(read).toMatchObject({
      ok: true,
      value: { from: '2026-12-06T12:00:00.000Z', first: true },
    });
  });

  it('a failed visit or read is a failed New since, not an empty one', async () => {
    api.account.recordOrgVisit.mockRejectedValueOnce(new Error('identity 500'));
    expect(await (await load()).yours.newSince).toEqual({ ok: false });
  });
});

describe('For you: Continue and Your portals', () => {
  it('reads this org’s pieces under way, newest played first, with the count', async () => {
    const read = await (await load()).yours.continue;

    const [params] = api.access.getUserLibrary.mock.calls[0];
    expect(Object.fromEntries(params.entries())).toMatchObject({
      filter: 'in_progress',
      organizationId: ORG.id,
    });
    expect(read).toMatchObject({ ok: true, value: { total: 2 } });
    if (!read.ok) throw new Error('expected a read');
    expect(read.value.items.map((x) => x.id)).toEqual(['b', 'a']);
  });

  it('counts past the pool when there are more in progress than it holds', async () => {
    api.access.getUserLibrary.mockResolvedValueOnce({
      items: [libraryRow('a', '2026-12-12T08:00:00.000Z')],
      pagination: { total: 140 },
    } as never);
    const read = await (await load()).yours.continue;

    expect(read).toMatchObject({ ok: true, value: { total: 140 } });
  });

  it('a failed library read is a failed Continue, never an empty one', async () => {
    api.access.getUserLibrary.mockRejectedValueOnce(new Error('access 500'));
    expect(await (await load()).yours.continue).toEqual({ ok: false });
  });

  it('reads the portals this person is in, and a failure stays a failure', async () => {
    expect(await (await load()).yours.portals).toEqual({
      ok: true,
      value: [{ pageId: 'p1', courseId: 'c1', path: null }],
    });
    api.access.listEnrolledJourneys.mockRejectedValueOnce(new Error('500'));
    expect(await (await load()).yours.portals).toEqual({ ok: false });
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
    const read = await (await load()).yours.portals;
    expect(api.access.courseDashboard).toHaveBeenCalledWith('c1');
    expect(read.ok && read.value[0].path?.next?.contentId).toBe('x');

    api.access.courseDashboard.mockRejectedValueOnce(new Error('500'));
    expect(await (await load()).yours.portals).toEqual({
      ok: true,
      value: [{ pageId: 'p1', courseId: 'c1', path: null }],
    });
  });
});

describe('For you: the welcome’s standing', () => {
  it('a member: their plan, when it renews, and the year’s saving', async () => {
    api.subscription.getCurrent.mockResolvedValueOnce({
      status: 'active',
      billingInterval: 'month',
      currentPeriodEnd: '2027-01-14T00:00:00.000Z',
      cancelAtPeriodEnd: false,
      tier: { name: 'Circle', priceMonthly: 1000, priceAnnual: 9600 },
    } as never);
    const read = await (await load()).yours.standing;

    expect(read).toEqual({
      ok: true,
      value: {
        kind: 'member',
        tierName: 'Circle',
        periodEnd: '2027-01-14T00:00:00.000Z',
        ending: false,
        due: false,
        yearly: false,
        saving: { percent: 20, yearCents: 9600, twelveMonthsCents: 12000 },
      },
    });
  });

  it('a member whose payment did not go through: a payment is due (home-you U2)', async () => {
    api.subscription.getCurrent.mockResolvedValueOnce({
      status: 'past_due',
      billingInterval: 'month',
      currentPeriodEnd: '2027-01-14T00:00:00.000Z',
      cancelAtPeriodEnd: false,
      tier: { name: 'Circle', priceMonthly: 1000, priceAnnual: 9600 },
    } as never);
    const read = await (await load()).yours.standing;

    expect(read).toMatchObject({
      ok: true,
      value: { kind: 'member', tierName: 'Circle', due: true },
    });
  });

  it('a member paying by the year is offered no saving', async () => {
    api.subscription.getCurrent.mockResolvedValueOnce({
      status: 'active',
      billingInterval: 'year',
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
      tier: { name: 'Circle', priceMonthly: 1000, priceAnnual: 9600 },
    } as never);
    const read = await (await load()).yours.standing;

    expect(read).toMatchObject({
      ok: true,
      value: { kind: 'member', yearly: true, saving: null },
    });
  });

  it('the org’s team, with no membership of their own', async () => {
    api.org.getMyMembership.mockResolvedValueOnce({
      role: 'owner',
      status: 'active',
    } as never);
    expect(await (await load()).yours.standing).toEqual({
      ok: true,
      value: { kind: 'team' },
    });
  });

  it('anyone else: whether they follow, and the cheapest plan with its saving', async () => {
    expect(await (await load()).yours.standing).toEqual({
      ok: true,
      value: {
        kind: 'other',
        following: true,
        offer: {
          monthlyCents: 1000,
          saving: { percent: 20, yearCents: 9600, twelveMonthsCents: 12000 },
        },
      },
    });
  });

  it('a failed subscription read fails the standing: never offer a member a membership', async () => {
    api.subscription.getCurrent.mockRejectedValueOnce(new Error('ecom 500'));
    expect(await (await load()).yours.standing).toEqual({ ok: false });
  });
});

describe('For you: Start here’s pick', () => {
  it('comes from the org’s newest pieces', async () => {
    const data = await load();

    expect(publicReads()).toContainEqual(
      expect.objectContaining({ orgId: ORG.id, sort: 'newest' })
    );
    expect(data.startPick?.id).toBe('new-1');
  });

  it('is none when the catalogue cannot be read', async () => {
    api.content.getPublicContent.mockRejectedValue(new Error('content 500'));
    expect((await load()).startPick).toBeNull();
  });
});

describe('For you: the org’s half (Codex-4mxee.5.3)', () => {
  it('reads the org’s published portals, and picks its featured ones first', async () => {
    const data = await load();

    expect(api.access.listPublishedJourneys).toHaveBeenCalledWith(ORG.id, {
      limit: expect.any(Number),
    });
    expect(data.fromOrg.picks[0]).toMatchObject({
      kind: 'portal',
      portal: { pageId: 'portal-1' },
    });
    expect(data.fromOrg.portals.map((p) => p.pageId)).toEqual([
      'portal-1',
      'portal-2',
    ]);
  });

  it('never returns an `org`: the page spreads it over the layout’s', async () => {
    const data = await load();
    expect(data).not.toHaveProperty('org');
    expect(data).toHaveProperty('fromOrg');
  });

  it('a first sight of the picks keeps Picked up top, and remembers today', async () => {
    const data = await load();

    expect(data.fromOrg.pickedAtFoot).toBe(false);
    expect(cookies.set).toHaveBeenCalledWith(
      'codex-fy-picks',
      expect.stringMatching(/^2026-12-13\./),
      expect.objectContaining({ path: '/', httpOnly: true, secure: true })
    );
  });

  it('the same picks as on an earlier day send Picked to the foot', async () => {
    const first = await load();
    const key = (cookies.set.mock.calls[0]?.[1] as string).split('.')[1];
    expect(first.fromOrg.pickedAtFoot).toBe(false);

    cookies = { get: vi.fn(() => `2026-12-12.${key}`), set: vi.fn() };
    const again = await load();

    expect(again.fromOrg.pickedAtFoot).toBe(true);
    expect(cookies.set).not.toHaveBeenCalled();
  });

  it('no portal read is no picks of portals, never a failed page', async () => {
    api.access.listPublishedJourneys.mockRejectedValueOnce(new Error('500'));
    const data = await load();

    expect(data.fromOrg.portals).toEqual([]);
    expect(data.fromOrg.picks.every((p) => p.kind === 'piece')).toBe(true);
  });

  it('streams the topics, and a failed read stays a failure', async () => {
    expect(await (await load()).fromOrg.topics).toEqual({
      ok: true,
      value: [
        {
          id: 'c1',
          name: 'Ritual',
          slug: 'ritual',
          description: null,
          coverImageUrl: null,
          contentCount: 4,
        },
      ],
    });
    api.content.getPublicCategories.mockRejectedValueOnce(new Error('500'));
    expect(await (await load()).fromOrg.topics).toEqual({ ok: false });
  });
});

describe('For you: what opens the cards (Codex-4mxee.5.4)', () => {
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
    const data = await load();
    expect(await data.yours.access).toEqual({
      ok: true,
      value: {
        team: false,
        tierId: 'tier-circle',
        following: true,
        // A bought portal counts too: its card says bought, never its price.
        bought: ['bought-1', 'course-1'],
      },
    });
    const params = api.account.getPurchaseHistory.mock.calls[0]?.[0];
    expect(params?.get('status')).toBe('completed');
    // One subscription read serves the welcome and the cards.
    await data.yours.standing;
    expect(api.subscription.getCurrent).toHaveBeenCalledTimes(1);
  });

  it('the team sees everything', async () => {
    api.org.getMyMembership.mockResolvedValueOnce({
      role: 'admin',
      status: 'active',
    } as never);
    const read = await (await load()).yours.access;
    expect(read.ok && read.value.team).toBe(true);
  });

  it('a failed purchases read fails the labels, never prices what was bought', async () => {
    api.account.getPurchaseHistory.mockRejectedValueOnce(new Error('500'));
    expect(await (await load()).yours.access).toEqual({ ok: false });
  });
});
