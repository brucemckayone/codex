/**
 * A piece's paywall leads to pricing with that piece (`?for=`), and Subscribe
 * sends a stranger to sign in and back. The piece used to be lost on the way.
 * What the address is made of is `offer.test`'s; this is that the page hands
 * it its own.
 */
import { afterEach, expect, test, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const signIn = vi.hoisted(() => vi.fn());
vi.mock('$lib/pricing/offer', async (original) => ({
  ...(await original<typeof import('$lib/pricing/offer')>()),
  signInToSubscribe: signIn,
}));
vi.mock('$app/state', () => ({
  page: { url: new URL('https://films.test/pricing?for=salt-roads') },
}));
vi.mock('$app/navigation', () => ({
  invalidate: vi.fn(),
  invalidateAll: vi.fn(),
}));
vi.mock('$lib/remote/subscription.remote', () => ({}));
vi.mock('$lib/remote/account.remote', () => ({ openBillingPortal: vi.fn() }));
vi.mock('$lib/remote/branding.remote', () => ({
  getPricingFaq: vi.fn(async () => []),
}));
vi.mock('$lib/collections', () => ({ invalidateCollection: vi.fn() }));

import PricingPage from '../+page.svelte';

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

test('Subscribe, signed out: to sign in with this page’s whole address in hand', () => {
  // Followed as a place on this page, so nothing leaves the test.
  signIn.mockReturnValue('#signing-in');
  component = mount(PricingPage, {
    target: document.body,
    props: {
      data: {
        org: { id: 'org-1', name: 'Hollow Oak' },
        tiers: [
          {
            id: 'pro',
            name: 'Pro',
            sortOrder: 1,
            priceMonthly: 1200,
            priceAnnual: 12000,
          },
        ],
        currentSubscription: { data: null, loadError: false },
        isAuthenticated: false,
        contentPreview: Promise.resolve([]),
        portals: Promise.resolve([]),
        stats: Promise.resolve(null),
        forContent: Promise.resolve(null),
      },
    } as never,
  });
  flushSync();
  document
    .querySelector<HTMLElement>('[data-testid="tier-cta-subscribe"]')
    ?.click();
  expect(window.location.hash).toBe('#signing-in');
  const [at, plan, billing] = signIn.mock.calls[0] ?? [];
  expect(at?.searchParams.get('for')).toBe('salt-roads');
  expect([at?.pathname, plan, billing]).toEqual(['/pricing', 'pro', 'month']);
});
