/**
 * Studio → Monetisation as an admin of the space (owner's decision, 28 December
 * 2026: "Yes, admins may change plans and see payouts", "Keep Sales and
 * Subscribers owner-only").
 *
 * The money goes to the owner's account, so an admin reads the space's payout
 * status and never an account of their own, and is led to none of the pages
 * that are the owner's.
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const went = vi.hoisted(() => vi.fn(async (_to: string) => {}));
vi.mock('$app/navigation', () => ({
  goto: went,
  invalidateAll: vi.fn(async () => {}),
}));
vi.mock(
  '$app/state',
  () => import('$lib/components/support/__fixtures__/app-state.mock.svelte')
);
vi.mock(
  '$lib/remote/subscription.remote',
  () =>
    import(
      '$lib/components/studio/__fixtures__/subscription-remote.mock.svelte'
    )
);
vi.mock('$lib/remote/org.remote', () => ({
  getOrgSettings: () => ({
    current: { features: { enableSubscriptions: true } },
    error: undefined,
    loading: false,
  }),
}));

import {
  ACTIVE_ACCOUNT,
  fail,
  getMyConnectStatus,
  getOrganizationPayoutStatus,
  land,
  myConnectSlot,
  NO_ACCOUNT,
  orgPayoutSlot,
  reset,
  statsSlot,
  syncMyConnect,
  TWO_SUBSCRIBERS,
  tiersSlot,
} from '$lib/components/studio/__fixtures__/subscription-remote.mock.svelte';
import { setPage } from '$lib/components/support/__fixtures__/app-state.mock.svelte';
import type { SubscriptionTier } from '$lib/types';
import MonetisationPage from '../+page.svelte';

const ORG = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Hollow Oak',
};
const FOUNDING = {
  id: 'tier-0',
  name: 'Founding',
  description: null,
  priceMonthly: 999,
  priceAnnual: 9990,
  isRecommended: false,
} as unknown as SubscriptionTier;
const SPACE_IS_SET_UP = {
  isConnected: true,
  chargesEnabled: true,
  payoutsEnabled: true,
  status: 'active' as const,
};
const SPACE_HAS_NONE = {
  isConnected: false,
  chargesEnabled: false,
  payoutsEnabled: false,
  status: null,
};

let component: ReturnType<typeof mount> | null = null;
beforeEach(() => {
  reset();
  went.mockClear();
  getMyConnectStatus.mockClear();
  getOrganizationPayoutStatus.mockClear();
  setPage('/studio/monetisation');
  land(tiersSlot(), [FOUNDING]);
  land(statsSlot(), {
    ...TWO_SUBSCRIBERS,
    tierBreakdown: [
      {
        tierId: 'tier-0',
        tierName: 'Founding',
        subscriberCount: 2,
        mrrCents: 998,
      },
    ],
  } as never);
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

function open(userRole: 'admin' | 'owner' | 'creator') {
  component = mount(MonetisationPage, {
    target: document.body,
    props: { data: { userRole, org: ORG } } as never,
  });
  flushSync();
}
const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const create = () =>
  document.querySelector<HTMLButtonElement>('[data-tier-create]');
const button = (words: string) =>
  [...document.querySelectorAll('button')].find(
    (one) => one.textContent?.trim() === words
  );
const leadsTo = (address: string) =>
  document.querySelectorAll(`a[href^="${address}"]`).length;

describe('an admin of a space whose owner is set up', () => {
  beforeEach(() => {
    land(orgPayoutSlot(), SPACE_IS_SET_UP);
    // Their own account, were it read, isn't set up.
    land(myConnectSlot(), NO_ACCOUNT);
    open('admin');
  });

  test('has the page, with the plans, and may add one', () => {
    expect(went).not.toHaveBeenCalled();
    expect(text()).toContain('Founding');
    expect(create()?.disabled).toBe(false);
    expect(text()).toContain(m.monetisation_connect_active());
  });

  test("is asked for no account of their own, and offered none of the owner's", () => {
    expect(getMyConnectStatus).not.toHaveBeenCalled();
    expect(getOrganizationPayoutStatus).toHaveBeenCalledWith(ORG.id);
    expect(button(m.monetisation_connect_start())).toBeUndefined();
    expect(button(m.monetisation_connect_continue())).toBeUndefined();
    expect(button(m.monetisation_connect_dashboard())).toBeUndefined();
    expect(text()).toContain(m.monetisation_connect_description_admin());
    expect(text()).not.toContain(m.monetisation_connect_description());
  });

  test('sees how many pay for a plan, and no way to who they are', () => {
    expect(text()).toContain(m.monetisation_tier_subscribers({ count: '2' }));
    expect(leadsTo('/studio/subscribers')).toBe(0);
    expect(leadsTo('/studio/sales')).toBe(0);
  });
});

describe('an admin of a space whose owner is not set up', () => {
  beforeEach(() => {
    land(orgPayoutSlot(), SPACE_HAS_NONE);
    // Their own is: it says nothing about the space.
    land(myConnectSlot(), ACTIVE_ACCOUNT);
    open('admin');
  });

  test('reads that it waits on the owner, and is told to connect nothing', () => {
    expect(create()?.disabled).toBe(true);
    expect(text()).toContain(m.monetisation_tiers_requires_connect_admin());
    expect(text()).toContain(m.monetisation_feature_requires_connect_admin());
    expect(text()).not.toContain(m.monetisation_tiers_requires_connect());
    expect(text()).not.toContain(m.monetisation_feature_requires_connect());
    expect(text()).not.toContain(m.money_setup_stripe_missing_cta());
    expect(document.querySelector('.money-prompt')).toBeNull();
  });
});

describe('an admin', () => {
  test("whose read of the space's account failed isn't told it is theirs", () => {
    fail(orgPayoutSlot());
    open('admin');
    expect(text()).toContain(m.monetisation_connect_load_failed_admin());
    expect(text()).not.toContain(m.money_setup_load_failed());
  });

  test("with an address from the owner's set-up starts nothing at Stripe", () => {
    setPage('/studio/monetisation?connect=success');
    land(orgPayoutSlot(), SPACE_IS_SET_UP);
    open('admin');
    expect(syncMyConnect).not.toHaveBeenCalled();
  });
});

describe('the others', () => {
  test('the owner has their own account, its dashboard and the way to subscribers', () => {
    land(myConnectSlot(), ACTIVE_ACCOUNT);
    open('owner');
    expect(getOrganizationPayoutStatus).not.toHaveBeenCalled();
    expect(button(m.monetisation_connect_dashboard())).toBeDefined();
    expect(leadsTo('/studio/subscribers')).toBeGreaterThan(0);
    expect(text()).toContain(m.monetisation_connect_description());
  });

  test('a creator is sent to the dashboard', () => {
    open('creator');
    expect(went).toHaveBeenCalledWith('/studio');
    expect(document.querySelector('.monetisation')).toBeNull();
  });
});
