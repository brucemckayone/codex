/**
 * Subscription collection: the localStorage entry carries a waiting move
 * (Codex-2hxff.16, data design §8), so the paywall can say "You're moving to
 * Basic on 12 November". `tier` stays the plan the member is on.
 *
 * TanStack DB is mocked, as in `library.test.ts`.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCollection = vi.hoisted(() => ({
  state: new Map<string, unknown>(),
  insert: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}));
/** The course plans' collection (Codex-4mxee.10.7), its own mock. */
const mockPlans = vi.hoisted(() => ({
  state: new Map<string, unknown>(),
  insert: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}));
const remote = vi.hoisted(() => ({
  getCurrentSubscription: vi.fn(),
  getOrgCoursePlanStatuses: vi.fn(async () => [] as unknown[]),
}));

vi.mock('$app/environment', () => ({
  browser: true,
  dev: false,
  building: false,
  version: 'test',
}));
vi.mock('@tanstack/db', () => ({
  createCollection: vi.fn((options: { storageKey: string }) =>
    options.storageKey === 'codex-org-course-plans' ? mockPlans : mockCollection
  ),
  localStorageCollectionOptions: vi.fn((options) => options),
}));
vi.mock('$lib/remote/subscription.remote', () => remote);

import { loadSubscriptionFromServer } from './subscription';

const ORG_ID = 'org-hollow';
const PRO = { id: 'tier-pro', name: 'Pro', sortOrder: 2 };

function current(pendingTierChange: unknown) {
  return {
    tier: PRO,
    status: 'active',
    cancelAtPeriodEnd: false,
    currentPeriodEnd: '2026-11-12T00:00:00.000Z',
    pendingTierChange,
  };
}

describe('loadSubscriptionFromServer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCollection.state.clear();
    mockPlans.state.clear();
  });

  it('stores a waiting move beside the plan the member keeps', async () => {
    remote.getCurrentSubscription.mockResolvedValueOnce(
      current({
        kind: 'plan',
        tierId: 'tier-basic',
        tierName: 'Basic',
        amountCents: 500,
        billingInterval: 'month',
        effectiveAt: '2026-11-12T00:00:00.000Z',
        laterPrice: null,
      })
    );

    await loadSubscriptionFromServer(ORG_ID);

    expect(mockCollection.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        tier: PRO,
        pendingTierChange: {
          tierId: 'tier-basic',
          tierName: 'Basic',
          effectiveAt: '2026-11-12T00:00:00.000Z',
        },
      })
    );
  });

  it('stores null when nothing waits, or the worker sends no field', async () => {
    remote.getCurrentSubscription.mockResolvedValueOnce(current(undefined));

    await loadSubscriptionFromServer(ORG_ID);

    expect(mockCollection.insert).toHaveBeenCalledWith(
      expect.objectContaining({ pendingTierChange: null })
    );
  });
});

// Codex-4mxee.10.7: the org's course plans, for the payment dot, filled by
// the same refresh.
describe('loadSubscriptionFromServer: the org course plans', () => {
  const PAST_DUE = { id: 'cs-1', status: 'past_due', title: 'Breathwork' };

  beforeEach(() => {
    vi.clearAllMocks();
    mockCollection.state.clear();
    mockPlans.state.clear();
    remote.getCurrentSubscription.mockResolvedValue(null);
  });

  it("stores the org's course plans' statuses, membership or not", async () => {
    remote.getOrgCoursePlanStatuses.mockResolvedValueOnce([PAST_DUE]);

    await loadSubscriptionFromServer(ORG_ID);

    expect(remote.getOrgCoursePlanStatuses).toHaveBeenCalledWith(ORG_ID);
    expect(mockPlans.insert).toHaveBeenCalledWith({
      organizationId: ORG_ID,
      plans: [PAST_DUE],
    });
  });

  it('none: an empty list, so "known: none" is not "never read"', async () => {
    remote.getOrgCoursePlanStatuses.mockResolvedValueOnce([]);

    await loadSubscriptionFromServer(ORG_ID);

    expect(mockPlans.insert).toHaveBeenCalledWith({
      organizationId: ORG_ID,
      plans: [],
    });
  });

  it('a stored entry is replaced, so a paid retry takes the dot away', async () => {
    mockPlans.state.set(ORG_ID, { organizationId: ORG_ID, plans: [PAST_DUE] });
    remote.getOrgCoursePlanStatuses.mockResolvedValueOnce([
      { ...PAST_DUE, status: 'active' },
    ]);

    await loadSubscriptionFromServer(ORG_ID);

    // The update changes the draft it is handed (Codex-vx6dk): the library
    // ignores a returned value, which this test used to read as the write.
    // That the row really lands is proved on the real library, in
    // upserts-land.test.ts.
    const [key, apply] = mockPlans.update.mock.calls[0] ?? [];
    expect(key).toBe(ORG_ID);
    const draft = { organizationId: ORG_ID, plans: [PAST_DUE] };
    (apply as (draft: object) => void)(draft);
    expect(draft).toEqual({
      organizationId: ORG_ID,
      plans: [{ ...PAST_DUE, status: 'active' }],
    });
    expect(mockPlans.insert).not.toHaveBeenCalled();
  });

  it("a failed course-plan read keeps what is stored and never costs the membership's entry", async () => {
    remote.getCurrentSubscription.mockResolvedValueOnce(current(null));
    remote.getOrgCoursePlanStatuses.mockRejectedValueOnce(new Error('down'));

    await loadSubscriptionFromServer(ORG_ID);

    expect(mockCollection.insert).toHaveBeenCalledWith(
      expect.objectContaining({ tier: PRO })
    );
    expect(mockPlans.insert).not.toHaveBeenCalled();
    expect(mockPlans.update).not.toHaveBeenCalled();
    expect(mockPlans.delete).not.toHaveBeenCalled();
  });
});
