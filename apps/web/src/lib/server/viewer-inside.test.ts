// @vitest-environment node
/**
 * The inside gate (Codex-4mxee.4.2): following, bought, a member, or on a
 * portal's plan gets the frame; anyone else, and anyone signed out, keeps
 * today's pages.
 *
 * A signal that is not read is UNKNOWN, never "no" (Codex-4mxee.10.8): the
 * rate limit refused a follower's reads for a minute and the gate turned them
 * into a visitor (places 303'd to Explore). The fake's `status: 'active'` is
 * what organization-api now sends (organization-service-my-membership.test.ts
 * pins it); before that fix it was a field the real API never sent.
 *
 * BOUGHT IS EITHER KIND (Codex-4mxee.14). Someone who had bought only a
 * portal was a visitor: the gate read the library with accessType=purchased,
 * and a portal's pieces carry the course's provenance there, never
 * `purchased` (packages/access content-access/library.ts). The fake answers
 * each read as its worker does: the purchase history filters by the person's
 * org and status and holds both kinds (purchase-history-filter.ts); the
 * library's `purchased` holds content purchases only; a portal plan is a
 * course subscription, not a membership (course-subscription-service.ts
 * writes no organization_memberships row).
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('$lib/observability', () => ({
  logger: { warn: vi.fn() },
}));

import { isInside, readInsideSignals, readViewerInside } from './viewer-inside';

const ORG = '0b8f3c2e-5a4d-4e1f-9c7b-2d6a8e9f1a3b';
const OTHER = '9d1e2f3a-4b5c-4d6e-8f70-112233445566';

interface Purchase {
  organizationId: string;
  status: 'pending' | 'completed' | 'refunded' | 'failed';
  contentId?: string;
  courseId?: string;
}

const page = <T>(items: T[], params?: URLSearchParams) => {
  const limit = Number(params?.get('limit') ?? 20);
  return {
    items: items.slice(0, limit),
    pagination: {
      page: 1,
      limit,
      total: items.length,
      totalPages: Math.ceil(items.length / limit),
    },
  };
};

function fakeApi({
  following = false,
  role = null as string | null,
  status = 'active',
  purchases = [] as Purchase[],
  plans = [] as { organizationId: string }[],
  fail = [] as string[],
} = {}) {
  const maybe = <T>(name: string, value: () => T) =>
    fail.includes(name)
      ? Promise.reject(new Error(`${name} down`))
      : Promise.resolve().then(value);
  return {
    org: {
      isFollowing: vi.fn(() => maybe('following', () => ({ following }))),
      getMyMembership: vi.fn(() =>
        maybe('member', () => ({
          role,
          status,
          joinedAt: null,
          pendingOwnershipOffer: null,
        }))
      ),
    },
    account: {
      // ecom GET /purchases: the person's own, by org and status, both kinds.
      getPurchaseHistory: vi.fn((params?: URLSearchParams) =>
        maybe('bought', () =>
          page(
            purchases.filter(
              (p) =>
                (!params?.get('organizationId') ||
                  p.organizationId === params.get('organizationId')) &&
                (!params?.get('status') || p.status === params.get('status'))
            ),
            params
          )
        )
      ),
    },
    access: {
      // content-api's library, accessType=purchased: content purchases only.
      getUserLibrary: vi.fn((params?: URLSearchParams) =>
        maybe('bought', () =>
          page(
            purchases.filter(
              (p) =>
                p.contentId &&
                p.status === 'completed' &&
                p.organizationId === params?.get('organizationId')
            ),
            params
          )
        )
      ),
    },
    subscription: {
      // ecom GET /subscriptions/courses/mine: live portal plans, by org.
      listMyCourseSubscriptions: vi.fn((params?: URLSearchParams) =>
        maybe('plan', () =>
          page(
            plans.filter(
              (p) => p.organizationId === params?.get('organizationId')
            ),
            params
          )
        )
      ),
    },
  };
}

type Api = Parameters<typeof readInsideSignals>[0];
const asApi = (fake: ReturnType<typeof fakeApi>) => fake as unknown as Api;
const signedIn = { id: 'u1' };

describe('isInside', () => {
  const none = { following: false, member: false, bought: false, plan: false };

  it('is inside on any one signal, and only then', () => {
    expect(isInside(none)).toBe(false);
    expect(isInside({ ...none, following: true })).toBe(true);
    expect(isInside({ ...none, member: true })).toBe(true);
    expect(isInside({ ...none, bought: true })).toBe(true);
    expect(isInside({ ...none, plan: true })).toBe(true);
  });

  it('a signal not read counts as inside: only four answered noes make a visitor', () => {
    expect(isInside({ ...none, following: null })).toBe(true);
    expect(isInside({ ...none, member: null })).toBe(true);
    expect(isInside({ ...none, bought: null })).toBe(true);
    expect(isInside({ ...none, plan: null })).toBe(true);
    expect(
      isInside({ following: null, member: null, bought: null, plan: null })
    ).toBe(true);
  });
});

describe('readInsideSignals', () => {
  it('a follower is following', async () => {
    const api = fakeApi({ following: true });
    expect(await readInsideSignals(asApi(api), ORG)).toEqual({
      following: true,
      member: false,
      bought: false,
      plan: false,
    });
  });

  it('any active membership is a member, a subscriber included', async () => {
    for (const role of ['owner', 'creator', 'member', 'subscriber']) {
      const signals = await readInsideSignals(asApi(fakeApi({ role })), ORG);
      expect(signals.member, role).toBe(true);
    }
  });

  it('an invited or inactive membership is not', async () => {
    for (const status of ['invited', 'inactive']) {
      const api = fakeApi({ role: 'member', status });
      expect((await readInsideSignals(asApi(api), ORG)).member, status).toBe(
        false
      );
    }
  });

  it('bought asks this org’s completed purchases, either kind, for one row', async () => {
    const api = fakeApi({
      purchases: [
        { organizationId: ORG, status: 'completed', contentId: 'p1' },
      ],
    });
    expect((await readInsideSignals(asApi(api), ORG)).bought).toBe(true);
    const params = api.account.getPurchaseHistory.mock.calls[0]?.[0];
    expect(params?.get('organizationId')).toBe(ORG);
    expect(params?.get('status')).toBe('completed');
    expect(params?.get('limit')).toBe('1');
  });

  it('a portal plan asks this org’s live course plans, for one row', async () => {
    const api = fakeApi({ plans: [{ organizationId: ORG }] });
    expect((await readInsideSignals(asApi(api), ORG)).plan).toBe(true);
    const params =
      api.subscription.listMyCourseSubscriptions.mock.calls[0]?.[0];
    expect(params?.get('organizationId')).toBe(ORG);
    expect(params?.get('limit')).toBe('1');
  });

  it('a read that fails reads as unknown, never no; the others still count', async () => {
    const api = fakeApi({
      following: true,
      purchases: [{ organizationId: ORG, status: 'completed', courseId: 'c1' }],
      fail: ['member', 'bought'],
    });
    expect(await readInsideSignals(asApi(api), ORG)).toEqual({
      following: true,
      member: null,
      bought: null,
      plan: false,
    });
  });
});

describe('readViewerInside', () => {
  it('reads nothing for someone signed out', async () => {
    const api = fakeApi({ following: true });
    expect(await readViewerInside(asApi(api), ORG, null)).toBe(false);
    expect(api.org.isFollowing).not.toHaveBeenCalled();
    expect(api.org.getMyMembership).not.toHaveBeenCalled();
    expect(api.account.getPurchaseHistory).not.toHaveBeenCalled();
    expect(api.subscription.listMyCourseSubscriptions).not.toHaveBeenCalled();
  });

  it('a signed-in visitor with no signal is not inside', async () => {
    expect(await readViewerInside(asApi(fakeApi()), ORG, signedIn)).toBe(false);
  });

  it('a signed-in follower is inside', async () => {
    const api = fakeApi({ following: true });
    expect(await readViewerInside(asApi(api), ORG, signedIn)).toBe(true);
  });

  it('someone who has bought only a portal is inside (Codex-4mxee.14)', async () => {
    const api = fakeApi({
      purchases: [{ organizationId: ORG, status: 'completed', courseId: 'c1' }],
    });
    expect(await readViewerInside(asApi(api), ORG, signedIn)).toBe(true);
  });

  it('someone who has bought only a piece is still inside', async () => {
    const api = fakeApi({
      purchases: [
        { organizationId: ORG, status: 'completed', contentId: 'p1' },
      ],
    });
    expect(await readViewerInside(asApi(api), ORG, signedIn)).toBe(true);
  });

  it('someone on a portal’s plan only is inside', async () => {
    const api = fakeApi({ plans: [{ organizationId: ORG }] });
    expect(await readViewerInside(asApi(api), ORG, signedIn)).toBe(true);
  });

  it('a purchase that was refunded does not make someone inside', async () => {
    const api = fakeApi({
      purchases: [
        { organizationId: ORG, status: 'refunded', courseId: 'c1' },
        { organizationId: ORG, status: 'refunded', contentId: 'p1' },
      ],
    });
    expect(await readViewerInside(asApi(api), ORG, signedIn)).toBe(false);
  });

  it('another org’s purchase or portal plan does not make someone inside this one', async () => {
    const api = fakeApi({
      purchases: [
        { organizationId: OTHER, status: 'completed', courseId: 'c1' },
        { organizationId: OTHER, status: 'completed', contentId: 'p1' },
      ],
      plans: [{ organizationId: OTHER }],
    });
    expect(await readViewerInside(asApi(api), ORG, signedIn)).toBe(false);
  });

  it('a follower whose organization-api reads are refused (rate limited) is still inside', async () => {
    const api = fakeApi({ following: true, fail: ['following', 'member'] });
    expect(await readViewerInside(asApi(api), ORG, signedIn)).toBe(true);
  });

  it('with every read refused, someone signed in is still inside', async () => {
    const api = fakeApi({ fail: ['following', 'member', 'bought', 'plan'] });
    expect(await readViewerInside(asApi(api), ORG, signedIn)).toBe(true);
  });
});

/**
 * The first answer that settles it (Codex-4mxee.10.18 step 12). following
 * and member are cached per person in organization-api; the purchase reads
 * are not. A follower's first byte waited for them all the same, as the gate
 * waited for all four. Now one signal that is not a no settles it, and only
 * four noes make a visitor.
 */
describe('readViewerInside answers as soon as it is known', () => {
  type PurchasePage = ReturnType<typeof page<Purchase>>;
  type PlanPage = ReturnType<typeof page<{ organizationId: string }>>;
  /** A read that has not answered yet, answered by hand. */
  function held<T>() {
    let answer: (value: T) => void = () => {};
    const promise = new Promise<T>((resolve) => {
      answer = resolve;
    });
    return { promise, answer };
  }
  const settledWithin = async (promise: Promise<boolean>) => {
    let value: boolean | 'pending' = 'pending';
    void promise.then((v) => {
      value = v;
    });
    for (let i = 0; i < 10; i++) await Promise.resolve();
    return value;
  };

  it('a follower is inside while the purchase reads have not answered', async () => {
    const api = fakeApi({ following: true });
    const bought = held<PurchasePage>();
    const plan = held<PlanPage>();
    api.account.getPurchaseHistory.mockReturnValue(bought.promise);
    api.subscription.listMyCourseSubscriptions.mockReturnValue(plan.promise);
    expect(
      await settledWithin(readViewerInside(asApi(api), ORG, signedIn))
    ).toBe(true);
  });

  it('a member is inside while the purchase reads have not answered', async () => {
    const api = fakeApi({ role: 'admin' });
    const bought = held<PurchasePage>();
    api.account.getPurchaseHistory.mockReturnValue(bought.promise);
    expect(
      await settledWithin(readViewerInside(asApi(api), ORG, signedIn))
    ).toBe(true);
  });

  it('a visitor is not answered until the last no', async () => {
    const api = fakeApi();
    const plan = held<PlanPage>();
    api.subscription.listMyCourseSubscriptions.mockReturnValue(plan.promise);
    const answer = readViewerInside(asApi(api), ORG, signedIn);
    expect(await settledWithin(answer)).toBe('pending');
    plan.answer(page([]));
    expect(await answer).toBe(false);
  });

  it('a buyer whose follow and membership are noes waits for the purchase', async () => {
    const api = fakeApi();
    const bought = held<PurchasePage>();
    api.account.getPurchaseHistory.mockReturnValue(bought.promise);
    const answer = readViewerInside(asApi(api), ORG, signedIn);
    expect(await settledWithin(answer)).toBe('pending');
    bought.answer(page([{ organizationId: ORG, status: 'completed' }]));
    expect(await answer).toBe(true);
  });

  it('is isInside of all four, for every way each can answer', async () => {
    const ways = [true, false, null] as const;
    let cases = 0;
    for (const following of ways)
      for (const member of ways)
        for (const bought of ways)
          for (const plan of ways) {
            const fail = Object.entries({ following, member, bought, plan })
              .filter(([, v]) => v === null)
              .map(([k]) => k);
            const api = fakeApi({
              following: following === true,
              role: member === true ? 'member' : null,
              purchases:
                bought === true
                  ? [{ organizationId: ORG, status: 'completed' }]
                  : [],
              plans: plan === true ? [{ organizationId: ORG }] : [],
              fail,
            });
            const expected = isInside({ following, member, bought, plan });
            expect(
              await readViewerInside(asApi(api), ORG, signedIn),
              JSON.stringify({ following, member, bought, plan })
            ).toBe(expected);
            cases++;
          }
    expect(cases).toBe(81);
  });
});
