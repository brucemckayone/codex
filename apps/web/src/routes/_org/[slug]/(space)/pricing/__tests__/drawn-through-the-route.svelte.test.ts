/**
 * Pricing where the org's look draws it, through its own route. Today's script
 * is still there, and stands aside: opened with `?tierId=` by somebody signed
 * in, ONE checkout is started, and it is the drawn page's.
 */
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const at = vi.hoisted(() => ({ url: new URL('https://space.test/pricing') }));
const checkout = vi.hoisted(() => vi.fn());
const questions = vi.hoisted(() => vi.fn(async () => []));
const placeSets = vi.hoisted(() => vi.fn());
vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return at.url;
    },
    state: {},
    data: {},
  },
}));
vi.mock('$app/navigation', () => ({
  goto: vi.fn(),
  invalidate: vi.fn(),
  invalidateAll: vi.fn(),
  afterNavigate: vi.fn(),
  beforeNavigate: vi.fn(),
}));
vi.mock('$lib/remote/subscription.remote', () => ({
  createSubscriptionCheckoutSession: checkout,
}));
vi.mock('$lib/remote/account.remote', () => ({ openBillingPortal: vi.fn() }));
vi.mock('$lib/remote/pricing-questions.remote', () => ({
  getPricingQuestions: questions,
}));
vi.mock('$lib/collections', () => ({ invalidateCollection: vi.fn() }));
vi.mock('$lib/piece/join', () => ({ joinSpace: vi.fn() }));
vi.mock('$lib/org-copy/place-sets', () => ({ placeSets }));

import Drawn from '$lib/look/drawn/pages/Plans.svelte';
import PricingPage from '../+page.svelte';

const SETS = { later: async () => undefined };
let mounted: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  at.url = new URL(
    'https://space.test/pricing?tierId=pro&billingInterval=year'
  );
  checkout.mockReset().mockReturnValue(new Promise(() => {}));
  questions.mockClear();
  placeSets.mockReset().mockReturnValue(SETS);
});
afterEach(async () => {
  if (mounted) await unmount(mounted);
  mounted = null;
  document.body.replaceChildren();
});

async function open(drawn: boolean, inside = false) {
  mounted = mount(PricingPage, {
    target: document.body,
    props: {
      data: {
        org: { id: 'org-1', slug: 'space', name: 'Hollow Oak' },
        tiers: [
          { id: 'pro', name: 'Pro', priceMonthly: 1200, priceAnnual: 12000 },
        ],
        currentSubscription: { data: null, loadError: false },
        isAuthenticated: true,
        contentPreview: Promise.resolve([]),
        portals: Promise.resolve([]),
        stats: Promise.resolve(null),
        forContent: Promise.resolve(null),
        gives: null,
        inside,
        drawn: drawn ? { Page: Drawn, sheet: '' } : null,
      },
    } as never,
  });
  for (let i = 0; i < 6; i++) {
    flushSync();
    await new Promise((done) => setTimeout(done, 0));
  }
}

test.each([
  ['drawn', true, '.pn', '.pricing-page'],
  ['today’s', false, '.pricing-page', '.pn'],
])('%s: it alone is there, and one checkout is started', async (_name, drawn, there, gone) => {
  await open(drawn);
  expect(document.querySelector(there)).not.toBeNull();
  expect(document.querySelector(gone)).toBeNull();
  expect(checkout.mock.calls).toEqual([
    [{ tierId: 'pro', billingInterval: 'year', organizationId: 'org-1' }],
  ]);
  // Its questions are asked for once too.
  expect(questions).toHaveBeenCalledTimes(1);
});

test('the frame’s sets are for somebody inside alone', async () => {
  await open(true, false);
  expect(placeSets).not.toHaveBeenCalled();
  if (mounted) await unmount(mounted);
  await open(true, true);
  expect(placeSets).toHaveBeenCalled();
});
