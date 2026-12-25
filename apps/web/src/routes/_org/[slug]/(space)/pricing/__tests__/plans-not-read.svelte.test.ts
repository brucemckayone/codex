/**
 * Pricing when the plans could not be read: it says so and can be asked again,
 * and it says nothing it does not know. It used to tell people that a space
 * with plans had none, and that no plan had the piece they came for.
 */
import { afterEach, expect, test, vi } from 'vitest';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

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

async function show(tiersFailed: boolean) {
  component = mount(PricingPage, {
    target: document.body,
    props: {
      data: {
        org: { id: 'org-1', name: 'Hollow Oak' },
        tiers: [],
        tiersFailed,
        currentSubscription: { data: null, loadError: false },
        isAuthenticated: false,
        enableSubscriptions: true,
        contentPreview: Promise.resolve([]),
        portals: Promise.resolve([]),
        stats: Promise.resolve(null),
        forContent: Promise.resolve({
          title: 'Salt Roads',
          slug: 'salt-roads',
          includedInTierIds: ['pro'],
        }),
      },
    } as never,
  });
  for (let i = 0; i < 5; i++) await Promise.resolve();
  flushSync();
}
const text = () => document.body.textContent ?? '';
const again = () =>
  document.querySelector<HTMLAnchorElement>(
    '[data-testid="pricing-plans-again"]'
  );

test('not read: said, with a way to ask again that keeps where they came from', async () => {
  await show(true);
  expect(text()).toContain(m.drawn_plans_unread());
  expect(text()).not.toContain(m.pricing_no_tiers());
  expect(again()?.getAttribute('href')).toBe('/pricing?for=salt-roads');
  // A whole new page, so it works before any script has.
  expect(again()?.hasAttribute('data-sveltekit-reload')).toBe(true);
});

test('not read: it is not known that no plan has the piece, so it is not said', async () => {
  await show(true);
  expect(text()).not.toContain(
    m.pricing_for_content_none({ title: 'Salt Roads' })
  );
  expect(text()).toContain(m.pricing_for_content_back({ title: 'Salt Roads' }));
});

test('none: said as before', async () => {
  await show(false);
  expect(text()).toContain(m.pricing_no_tiers());
  expect(again()).toBeNull();
  expect(text()).toContain(m.pricing_for_content_none({ title: 'Salt Roads' }));
});
