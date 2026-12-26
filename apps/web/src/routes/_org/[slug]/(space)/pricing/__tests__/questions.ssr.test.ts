// @vitest-environment node

/**
 * The pricing page as the server sends it (Codex-a66cp): the plans are there,
 * and no question of anybody's. Ours stood in this HTML once, for every space,
 * and were read as the space's own promises.
 */
import { render } from 'svelte/server';
import { expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ browser: false, dev: true }));
vi.mock('$app/state', () => ({
  page: { url: new URL('https://films.revelations.studio/pricing') },
}));
vi.mock('$app/navigation', () => ({
  invalidate: vi.fn(),
  invalidateAll: vi.fn(),
}));
vi.mock('$lib/remote/subscription.remote', () => ({}));
vi.mock('$lib/remote/account.remote', () => ({ openBillingPortal: vi.fn() }));
vi.mock('$lib/remote/branding.remote', () => ({ getPricingFaq: vi.fn() }));
const ask = vi.hoisted(() => vi.fn());
vi.mock('$lib/remote/pricing-questions.remote', () => ({
  getPricingQuestions: ask,
}));
vi.mock('$lib/collections', () => ({ invalidateCollection: vi.fn() }));
// The frame's sets, for the drawn page alone.
vi.mock('$lib/org-copy/place-sets', () => ({ placeSets: vi.fn() }));

import PricingPage from '../+page.svelte';

it('holds their place and asks for nothing', async () => {
  const { body } = await render(PricingPage, {
    props: {
      data: {
        org: { id: 'org-1', slug: 'hollow-oak', name: 'Hollow Oak' },
        tiers: [
          {
            id: 'plan-1',
            organizationId: 'org-1',
            name: 'Heartwood',
            description: 'All of it',
            sortOrder: 1,
            priceMonthly: 500,
            priceAnnual: 5000,
            isRecommended: false,
            isActive: true,
          },
        ],
        currentSubscription: { data: null, loadError: false },
        isAuthenticated: false,
        enableSubscriptions: true,
        contentPreview: Promise.resolve([]),
        portals: Promise.resolve([]),
        stats: Promise.resolve(null),
        forContent: Promise.resolve(null),
      },
    } as never,
  });
  expect(body).toContain('Heartwood');
  expect(body).not.toContain('Can I cancel anytime?');
  expect(body).not.toContain('faq-title');
  expect(body.match(/faq__held-row/g)).toHaveLength(3);
  expect(ask).not.toHaveBeenCalled();
});
