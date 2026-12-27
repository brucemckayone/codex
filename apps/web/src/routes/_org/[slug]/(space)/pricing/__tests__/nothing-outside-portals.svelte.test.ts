/**
 * Today's pricing page for a space with little, or nothing, outside its
 * portals. What is only in a portal is in no public count and on no public
 * list (Codex-i1o4a): with nothing outside there is no band at all, and with
 * less than the front page would count, the band says no numbers either.
 */
import { afterEach, expect, test, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/state', () => ({
  page: {
    get url() {
      return new URL('https://films.revelations.studio/pricing');
    },
  },
}));
vi.mock('$app/navigation', () => ({
  invalidate: vi.fn(async () => {}),
  invalidateAll: vi.fn(async () => {}),
}));
vi.mock('$lib/remote/subscription.remote', () => ({
  previewSubscriptionTierChange: vi.fn(),
  changeSubscriptionTier: vi.fn(),
  createSubscriptionCheckoutSession: vi.fn(),
  reactivateSubscription: vi.fn(),
  resumeSubscription: vi.fn(),
}));
vi.mock('$lib/remote/account.remote', () => ({ openBillingPortal: vi.fn() }));
vi.mock('$lib/remote/branding.remote', () => ({
  getPricingFaq: vi.fn(async () => []),
}));
vi.mock('$lib/collections', () => ({
  invalidateCollection: vi.fn(async () => {}),
}));

import PricingPage from '../+page.svelte';

const ORG = { id: '00000000-0000-4000-8000-000000000001', name: 'Hollow Oak' };
const PLAN = {
  id: '00000000-0000-4000-8000-0000000000b1',
  organizationId: ORG.id,
  name: 'Basic',
  description: 'Basic plan',
  sortOrder: 1,
  priceMonthly: 500,
  priceAnnual: 5000,
  isRecommended: false,
  isActive: true,
};

let page: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (page) unmount(page);
  page = null;
  document.body.innerHTML = '';
});

/** The band's numbers, or null where there is no band. */
async function band(total: number, seconds: number, items: object[]) {
  page = mount(PricingPage, {
    target: document.body,
    props: {
      data: {
        org: ORG,
        tiers: [PLAN],
        currentSubscription: { data: null, loadError: false },
        isAuthenticated: false,
        enableSubscriptions: true,
        contentPreview: Promise.resolve(items),
        portals: Promise.resolve([]),
        stats: Promise.resolve({
          content: { total, video: total, audio: 0, written: 0 },
          totalDurationSeconds: seconds,
          creators: 1,
          totalViews: 0,
          categories: [],
        }),
        forContent: Promise.resolve(null),
      },
    } as never,
  });
  flushSync();
  for (let i = 0; i < 5; i++) await Promise.resolve();
  flushSync();
  if (!document.querySelector('.preview')) return null;
  return [...document.querySelectorAll('.preview__stat-number')].map((n) =>
    n.textContent?.trim()
  );
}

const FILM = {
  id: 'c1',
  title: 'Salt Roads',
  contentType: 'video',
  thumbnailUrl: null,
};

test('six pieces: it says how much there is', async () => {
  expect(await band(6, 7200, [FILM])).toEqual(['6', '1', '2']);
  expect(document.querySelectorAll('.preview [role="list"]')).toHaveLength(1);
});

test('five: what is here, and the way to it, with no number and nothing where the numbers stood', async () => {
  expect(await band(5, 7200, [FILM])).toEqual([]);
  expect(document.querySelector('.preview__stats')).toBeNull();
  expect(document.querySelector('.preview [role="list"]')).toBeNull();
  const foot = document.querySelector('.preview__footer');
  expect(foot?.children).toHaveLength(1);
  expect(foot?.querySelector('a')?.getAttribute('href')).toBe('/explore');
});

test('one with everything in portals has no band, and so no nought', async () => {
  expect(await band(0, 0, [])).toBeNull();
});
