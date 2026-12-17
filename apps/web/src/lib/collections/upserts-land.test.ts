/**
 * The four upserts land (Codex-vx6dk): a second load with a changed value
 * changes what the collection holds. Run against the REAL @tanstack/db, so a
 * write the library ignores fails here; the sites' own tests mock the
 * collection and could not see it.
 *
 * - The membership (subscription.ts): a tier or status change reached the
 *   browser's copy only after sign-out cleared it.
 * - The course plans (subscription.ts, part 10.7): the payment dot outlived a
 *   fixed payment.
 * - The library (hydration.ts): a row never updated in place.
 * - A dismissal (dismissals.ts): dismissing again kept the old time. Worse,
 *   no live query holds that collection, so it never started and no
 *   dismissal was ever read back: `isDismissed` was always false.
 *
 * `src/tests/mocks.ts` mocks @tanstack/db for every web test, which is how the
 * sites' own tests never met the library; this file takes the real one.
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

vi.unmock('@tanstack/db');

vi.mock('$app/environment', () => ({
  browser: true,
  dev: false,
  building: false,
  version: 'test',
}));

const remote = vi.hoisted(() => ({
  getCurrentSubscription: vi.fn(),
  getOrgCoursePlanStatuses: vi.fn(),
}));
vi.mock('$lib/remote/subscription.remote', () => remote);
vi.mock('$lib/remote/library.remote', () => ({
  getUserLibrary: vi.fn(),
  clearOrgHistory: vi.fn(),
  getSavedItems: vi.fn(),
  saveItem: vi.fn(),
  unsaveItem: vi.fn(),
  savePlaybackProgress: vi.fn(),
  getPlaybackProgress: vi.fn(),
}));

import { dismiss, dismissalCollection, isDismissed } from './dismissals';
import { hydrateCollection } from './hydration';
import type { LibraryItem } from './library';
import { libraryCollection } from './library';
import {
  loadSubscriptionFromServer,
  orgCoursePlansCollection,
  subscriptionCollection,
} from './subscription';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const BASIC = { id: 'tier-basic', name: 'Basic', sortOrder: 1 };
const PRO = { id: 'tier-pro', name: 'Pro', sortOrder: 2 };

function membership(tier: typeof BASIC, status = 'active') {
  return {
    tier,
    status,
    cancelAtPeriodEnd: false,
    currentPeriodEnd: '2026-12-31T00:00:00.000Z',
    pendingTierChange: null,
  };
}

// The page's live queries hold these three (the health banner, the payment
// dot, the library views), and a live query is what starts a collection's
// sync: an update meets a row only in a started collection. No live query
// holds the dismissals, so that collection must start itself (its own case).
beforeAll(async () => {
  await Promise.all([
    subscriptionCollection?.preload(),
    orgCoursePlansCollection?.preload(),
    libraryCollection?.preload(),
  ]);
});

beforeEach(() => {
  vi.clearAllMocks();
  remote.getCurrentSubscription.mockResolvedValue(null);
  remote.getOrgCoursePlanStatuses.mockResolvedValue([]);
});

describe('the membership (loadSubscriptionFromServer)', () => {
  it('a second load with a new tier and status changes the stored entry', async () => {
    const org = 'org-membership';
    remote.getCurrentSubscription.mockResolvedValueOnce(membership(BASIC));
    await loadSubscriptionFromServer(org, 'hollow');
    await settle();

    remote.getCurrentSubscription.mockResolvedValueOnce(
      membership(PRO, 'past_due')
    );
    await loadSubscriptionFromServer(org, 'hollow');
    await settle();

    expect(subscriptionCollection?.get(org)).toMatchObject({
      organizationSlug: 'hollow',
      tier: PRO,
      status: 'past_due',
    });
  });
});

describe('the course plans (loadSubscriptionFromServer)', () => {
  it('a paid retry takes the past-due plan out of the stored entry', async () => {
    const org = 'org-plans';
    const plan = { id: 'cs-1', status: 'past_due', title: 'Breathwork' };
    remote.getOrgCoursePlanStatuses.mockResolvedValueOnce([plan]);
    await loadSubscriptionFromServer(org);
    await settle();

    remote.getOrgCoursePlanStatuses.mockResolvedValueOnce([
      { ...plan, status: 'active' },
    ]);
    await loadSubscriptionFromServer(org);
    await settle();

    expect(orgCoursePlansCollection?.get(org)?.plans).toEqual([
      { ...plan, status: 'active' },
    ]);
  });
});

describe("the library (hydrateCollection('library'))", () => {
  it('a second hydration with a changed row changes the stored row', async () => {
    const row = (positionSeconds: number) =>
      ({
        content: { id: 'piece-1', title: 'Fire Ceremony at Dusk' },
        progress: { positionSeconds, completed: false },
      }) as unknown as LibraryItem;
    hydrateCollection('library', [row(10)]);
    await settle();

    hydrateCollection('library', [row(95)]);
    await settle();

    expect(libraryCollection?.get('piece-1')).toMatchObject({
      progress: { positionSeconds: 95 },
    });
  });
});

describe('a dismissal (dismiss)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('a dismissal is read back: the collection starts itself, as no live query holds it', async () => {
    dismiss('price-note:tier-1');
    await settle();

    expect(isDismissed('price-note:tier-1')).toBe(true);
  });

  it('dismissing again moves the stored time, so the expiry counts from it', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T09:00:00.000Z'));
    dismiss('subscribe-cta:org-1');
    await settle();

    vi.setSystemTime(new Date('2026-12-10T09:00:00.000Z'));
    dismiss('subscribe-cta:org-1');
    await settle();

    expect(dismissalCollection?.get('subscribe-cta:org-1')?.dismissedAt).toBe(
      '2026-12-10T09:00:00.000Z'
    );
  });
});
