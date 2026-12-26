/**
 * Today's pricing page for a space with everything it has inside portals. What
 * is only in a portal is in no public count and on no public list
 * (Codex-i1o4a), so the band of what is here has nothing to show, and must not
 * stand there to say "0 titles".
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

test('a space with a film a visitor can find says how much there is', async () => {
  const film = {
    id: 'c1',
    title: 'Salt Roads',
    contentType: 'video',
    thumbnailUrl: null,
  };
  expect((await band(1, 7200, [film]))?.[0]).toBe('1');
});

test('one with everything in portals has no band, and so no nought', async () => {
  expect(await band(0, 0, [])).toBeNull();
});
