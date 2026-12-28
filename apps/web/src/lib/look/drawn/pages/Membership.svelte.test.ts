/**
 * Membership, drawn: every state of a plan says what today's page says of it,
 * every read has three answers, and each button asks the server the same
 * thing. Every remote is a double: nothing reaches Stripe. The rules of a
 * move are `$lib/membership/plan-change`'s own tests.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlaceSets } from '$lib/org-copy/place-sets';
import type { MembershipPageData } from '$lib/server/membership-page';
import type {
  CurrentSubscription,
  SubscriptionTier,
  UserCourseSubscription,
} from '$lib/types';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const subscription = vi.hoisted(() => ({
  getCurrentSubscription: vi.fn(),
  getMembershipCards: vi.fn(),
  listMembershipInvoices: vi.fn(),
  listOrgCoursePlans: vi.fn(),
  previewSubscriptionTierChange: vi.fn(),
  changeSubscriptionTier: vi.fn(),
  cancelSubscription: vi.fn(),
  reactivateSubscription: vi.fn(),
  keepCurrentPlan: vi.fn(),
  previewCoursePlanBillingChange: vi.fn(),
  changeCoursePlanBilling: vi.fn(),
  cancelCourseSubscription: vi.fn(),
  reactivateCourseSubscription: vi.fn(),
  keepCoursePlanBilling: vi.fn(),
}));
vi.mock('$lib/remote/subscription.remote', () => subscription);
const account = vi.hoisted(() => ({
  listOrgPurchases: vi.fn(),
  getPurchaseReceipt: vi.fn(),
  openBillingPortal: vi.fn(),
}));
vi.mock('$lib/remote/account.remote', () => account);
const toasts = vi.hoisted(() => ({
  add: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));
vi.mock('$lib/components/ui/Toast', () => ({ toast: toasts }));
vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({
  page: { url: new URL('http://space.test/membership'), state: {} },
}));
vi.mock('$app/navigation', () => ({
  afterNavigate: vi.fn(),
  goto: vi.fn(),
  pushState: vi.fn(),
}));
/** This browser's own rows of what they played. */
const rows = vi.hoisted(() => ({ data: [] as object[] }));
vi.mock('$lib/collections', () => ({
  progressCollection: {},
  useLiveQuery: () => rows,
}));
vi.mock('$lib/collections/saved', () => ({
  savedCollection: undefined,
  savePiece: vi.fn(),
  unsavePiece: vi.fn(),
  loadSavedFromServer: vi.fn(),
}));

import { barTools } from '$lib/components/layout/ActionBar/bar-tools.svelte';
import * as m from '$paraglide/messages';
import { aPiece, SOLD, WITH_PLAN } from '../explore/__fixtures__/pieces';
import Membership from './Membership.svelte';

const TIER_ID = WITH_PLAN.includedInTierIds?.[0] ?? 'soul';
const SOUL = {
  id: TIER_ID,
  name: 'Soul Path',
  priceMonthly: 1500,
  priceAnnual: 15000,
  sortOrder: 1,
} as SubscriptionTier;
const DEEP = {
  id: 'deep',
  name: 'Deep Path',
  priceMonthly: 4000,
  priceAnnual: 40000,
  sortOrder: 2,
} as SubscriptionTier;
const current = (over: Partial<CurrentSubscription> = {}) =>
  ({
    id: 'sub-1',
    status: 'active',
    billingInterval: 'month',
    amountCents: 1500,
    cancelAtPeriodEnd: false,
    currentPeriodEnd: '2031-01-14T10:00:00.000Z',
    pendingTierChange: null,
    tier: SOUL,
    ...over,
  }) as CurrentSubscription;
const card = (last4: string, over = {}) => ({
  kind: 'membership',
  id: 'sub-1',
  planName: 'Soul Path',
  status: 'active',
  nextAttempt: null,
  card: { brand: 'visa', last4, expMonth: 8, expYear: 2031 },
  ...over,
});
const plan = (over: Partial<UserCourseSubscription> = {}) =>
  ({
    id: 'cs-1',
    status: 'active',
    billingInterval: 'month',
    amountCents: 800,
    currentPeriodEnd: '2031-01-30T18:00:00.000Z',
    cancelAtPeriodEnd: false,
    disputedAt: null,
    waitingBilling: null,
    canReactivate: false,
    sellsBoth: true,
    course: { id: 'c1', title: 'Bone Deep', slug: 'bone-deep', offSale: false },
    ...over,
  }) as UserCourseSubscription;
const PREVIEW = {
  amountDueCents: 14250,
  prorationLineItems: [],
  newRecurringAmountCents: 15000,
  newRecurringInterval: 'year',
  prorationDate: 1926000000,
  takesEffect: 'now',
  quote: 'quote_1',
};

const PIECES = [
  aPiece('one', WITH_PLAN),
  aPiece('two', { ...WITH_PLAN, ...SOLD, contentType: 'audio' }),
  aPiece('three'),
];
const PORTAL = {
  pageId: 'p1',
  slug: 'bone-deep',
  title: 'Bone Deep',
  courseId: 'c1',
  priceCents: null,
  stageCount: 3,
  practiceCount: 4,
  coverImageUrl: null,
  includedInTierIds: [TIER_ID],
};
const catalogueOf = (pieces = PIECES, capped = false) => ({
  kinds: { video: { ok: true, pieces, total: pieces.length, capped } },
  portals: { ok: true, value: [PORTAL] },
  plans: { ok: true, value: [SOUL] },
});
const STANDING = { ok: true, value: { team: false, tierId: null, bought: [] } };
function setsOf(
  catalogue: unknown = catalogueOf(),
  standing: unknown = STANDING,
  yours: unknown = { ok: true, value: [] }
): PlaceSets {
  const sets: Record<string, unknown> = {
    catalogue,
    standing,
    activity: { yours },
  };
  return {
    now: (name: string) => sets[name],
    later: async (name: string) => sets[name],
  } as unknown as PlaceSets;
}
const NEVER = new Promise<never>(() => {});

let component: ReturnType<typeof mount> | null = null;
const settle = async () => {
  for (let i = 0; i < 16; i++) {
    await Promise.resolve();
    flushSync();
  }
};
async function show(
  held: CurrentSubscription | null,
  {
    tiers = [SOUL],
    sets = setsOf(),
    choose = null as 'year' | null,
    read = true,
  } = {}
) {
  component = mount(Membership, {
    target: document.body,
    props: {
      data: {
        plan: read
          ? { ok: true, value: { current: held, tiers } }
          : { ok: false },
        looks: Promise.resolve({ ok: true, value: [] }),
        choose,
      } as MembershipPageData & { choose: 'year' | null },
      org: { id: 'org-1', slug: 'space', name: 'MARROW' },
      sets,
    },
  });
  flushSync();
  await settle();
}
/** Where the focus is, once the page has changed (`tick` waits for a task). */
async function focused() {
  await new Promise((done) => setTimeout(done, 5));
  return document.activeElement?.textContent?.trim();
}
const root = document.body;
const said = () => (root.textContent ?? '').replace(/\s+/g, ' ');
const buttons = (words: RegExp) =>
  [...root.querySelectorAll('button')].filter((b) =>
    words.test((b.textContent ?? '').trim())
  );
async function press(words: RegExp) {
  const [b] = buttons(words);
  expect(b, `a button saying ${words}`).toBeDefined();
  b?.click();
  await settle();
}
const headings = () =>
  [...root.querySelectorAll('h1, h2, h3:not(.cd__t)')].map((h) =>
    (h.textContent ?? '').trim()
  );

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('scrollTo', vi.fn());
  for (const fn of [
    ...Object.values(subscription),
    ...Object.values(account),
    ...Object.values(toasts),
  ])
    fn.mockReset();
  subscription.getMembershipCards.mockResolvedValue([card('4242')]);
  subscription.listMembershipInvoices.mockResolvedValue({
    items: [],
    nextCursor: null,
  });
  subscription.listOrgCoursePlans.mockResolvedValue([]);
  account.listOrgPurchases.mockResolvedValue([]);
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  root.innerHTML = '';
  vi.unstubAllGlobals();
});

/**
 * A price beside what a plan opens is the other way to have it. It is said to
 * somebody without the plan, of nothing they have already, and not while what
 * they hold is not known. Never to a member: no page sells it to them.
 */
describe('"or its price, to keep"', () => {
  const SOLD_PORTAL = { ...PORTAL, priceCents: 2400 };
  const catalogue = {
    ...catalogueOf([aPiece('two', { ...WITH_PLAN, ...SOLD })]),
    portals: { ok: true, value: [SOLD_PORTAL] },
  };
  const standing = (over: object) => ({
    ok: true,
    value: { ...STANDING.value, ...over },
  });
  const asks = async (
    holds?: unknown,
    yours?: unknown,
    plan = null as CurrentSubscription | null
  ) => {
    await show(plan, { sets: setsOf(catalogue, holds, yours) });
    return {
      piece: said().includes('£12.99'),
      portal: said().includes('£24'),
    };
  };

  it('is said of a piece and of a portal they do not have', async () => {
    expect(await asks()).toEqual({ piece: true, portal: true });
  });

  it('is not said to a member, of anything', async () => {
    for (const plan of [current(), current({ cancelAtPeriodEnd: true })]) {
      expect(await asks(undefined, undefined, plan)).toEqual({
        piece: false,
        portal: false,
      });
      if (component) unmount(component);
      component = null;
    }
  });

  it('is not said of what they bought', async () => {
    expect(await asks(standing({ bought: ['two', 'c1'] }))).toEqual({
      piece: false,
      portal: false,
    });
  });

  it('is not said to the team', async () => {
    expect(await asks(standing({ team: true }))).toEqual({
      piece: false,
      portal: false,
    });
  });

  it('is not said while what they hold was not read', async () => {
    expect(await asks({ ok: false })).toEqual({ piece: false, portal: false });
  });

  it.each([
    ['could not be read', { ok: false }],
    ['are not in yet', undefined],
  ])('is not said of a portal while theirs %s', async (_, yours) => {
    const sets = setsOf(catalogue, undefined, null);
    (sets as { later: unknown }).later = async (name: string) =>
      name === 'activity'
        ? yours
          ? { yours }
          : NEVER
        : sets.now(name as 'standing');
    (sets as { now: unknown }).now = (
      (now) => (name: string) =>
        name === 'activity' ? undefined : now(name as 'standing')
    )(sets.now);
    // Nobody with a plan is told a price for what it opens, so: one without.
    await show(null, { sets });
    expect(said()).toContain('£12.99');
    expect(said()).not.toContain('£24');
  });

  it.each([
    ['open', { open: true }],
    [
      'held back by a payment',
      { open: false, disputeHold: 'purchase_dispute' },
    ],
  ])('is not said of a portal of theirs, %s', async (_, how) => {
    const mine = {
      ...SOLD_PORTAL,
      completedPractices: 1,
      totalPractices: 4,
      ...how,
    };
    expect((await asks(undefined, { ok: true, value: [mine] })).portal).toBe(
      false
    );
  });
});

describe('where a membership stands', () => {
  it('renews: its price said whole, and the day', async () => {
    await show(current());
    expect(said()).toContain(
      'Soul Path. £15 a month. It renews on 14 January 2031.'
    );
    expect(headings()).toEqual([
      'Your membership',
      'What it opens',
      'Pay by the year',
      'Your card',
      'Receipts',
      'Stopping',
    ]);
  });

  it('cancelled: until when, the way back, and nothing else to change', async () => {
    subscription.reactivateSubscription.mockResolvedValue({
      success: true,
      data: current(),
    });
    await show(current({ cancelAtPeriodEnd: true }));
    expect(said()).toContain('You cancelled. It ends on 14 January 2031');
    expect(said()).toContain('Keep your membership first.');
    expect(headings()).not.toContain('Stopping');
    expect(buttons(/^Move to a year$/)).toHaveLength(0);
    await press(/^Keep my membership$/);
    expect(subscription.reactivateSubscription).toHaveBeenCalledWith({
      organizationId: 'org-1',
    });
    expect(said()).toContain('It renews on 14 January 2031.');
  });

  it('a payment is due: said once, with the button to put it right', async () => {
    subscription.getMembershipCards.mockResolvedValue([
      card('4242', { status: 'past_due', nextAttempt: '2031-01-20T10:00:00Z' }),
    ]);
    account.openBillingPortal.mockRejectedValue(new Error('down'));
    await show(current({ status: 'past_due' }));
    expect(root.querySelectorAll('.mb__due')).toHaveLength(1);
    expect(said()).toContain('Your payment of £15 did not go through.');
    expect(said()).toContain('try again on 20 January 2031');
    await press(/^Change card$/);
    expect(account.openBillingPortal).toHaveBeenCalledWith({
      returnUrl: 'http://space.test/membership',
    });
    expect(toasts.error).toHaveBeenCalledTimes(1);
  });

  it.each([
    null,
    'year',
  ] as const)('a payment is due: the card first, and no word of a year (sent here with: %s)', async (choose) => {
    await show(current({ status: 'past_due' }), { choose });
    expect(headings()).toEqual([
      'Your membership',
      'What it opens',
      'Your card',
      'Receipts',
      'Stopping',
    ]);
    expect(buttons(/^Move to a year$/)).toHaveLength(0);
    expect(said()).not.toContain('£150');
    expect(subscription.previewSubscriptionTierChange).not.toHaveBeenCalled();
    expect(barTools()?.jumps.map(({ label }) => label)).toEqual([
      'What it opens',
      'Receipts',
      'Stopping',
    ]);
  });

  it('a year that moves to a month: says when, and can be stayed on', async () => {
    const year = { billingInterval: 'year', amountCents: 15000 } as const;
    subscription.keepCurrentPlan.mockResolvedValue({
      success: true,
      data: current(year),
    });
    await show(
      current({
        ...year,
        pendingTierChange: {
          kind: 'billing',
          billingInterval: 'month',
          amountCents: 1500,
          effectiveAt: '2031-01-14T10:00:00.000Z',
        } as CurrentSubscription['pendingTierChange'],
      })
    );
    expect(said()).toContain(
      'Moves to monthly on 14 January 2031: £15 a month.'
    );
    expect(buttons(/^Move to a month$/)).toHaveLength(0);
    await press(/^Stay yearly$/);
    expect(subscription.keepCurrentPlan).toHaveBeenCalledTimes(1);
    expect(buttons(/^Move to a month$/)).toHaveLength(1);
  });

  it.each([
    [[SOUL, DEEP]],
    [[DEEP]],
  ])('a move to a cheaper plan waits: says so, and can be called off (%#)', async (tiers) => {
    subscription.keepCurrentPlan.mockResolvedValue({
      success: true,
      data: current({
        tier: DEEP,
        amountCents: 4000,
      } as Partial<CurrentSubscription>),
    });
    await show(
      current({
        tier: DEEP,
        amountCents: 1500,
        heldAmountCents: 4000,
        pendingTierChange: {
          kind: 'plan',
          tierId: SOUL.id,
          tierName: 'Soul Path',
          billingInterval: 'month',
          amountCents: 1500,
          effectiveAt: '2031-01-14T10:00:00.000Z',
        } as CurrentSubscription['pendingTierChange'],
      } as Partial<CurrentSubscription>),
      { tiers }
    );
    expect(headings()).toContain('Change plan');
    expect(headings()).not.toContain('Pay by the year');
    expect(said()).toContain('Moving to Soul Path on 14 January 2031.');
    expect(said()).not.toContain('It renews');
    await press(/^Keep current plan$/);
    expect(subscription.keepCurrentPlan).toHaveBeenCalledWith({
      organizationId: 'org-1',
    });
    expect(said()).toContain('It renews on 14 January 2031.');
    expect(said()).not.toContain('Moving to');
  });

  it.each([
    [[SOUL], null],
    [[SOUL, DEEP], null],
    [[SOUL], 'year'],
  ] as const)('a payment in dispute: said, nothing to change, and it can be stopped (%#)', async (tiers, choose) => {
    await show(current({ disputedAt: '2030-12-20T10:00:00.000Z' }), {
      tiers: [...tiers],
      choose,
    });
    expect(said()).toContain('A payment for your plan is being looked into.');
    expect(said()).not.toMatch(/It renews|for as long as you stay/);
    expect(headings()).toEqual([
      'Your membership',
      'What it opens',
      'Your card',
      'Receipts',
      'Stopping',
    ]);
    expect(buttons(/^(Move to|See the plans|Switch to|Keep)/)).toHaveLength(0);
    expect(subscription.previewSubscriptionTierChange).not.toHaveBeenCalled();
    expect(barTools()?.jumps.map(({ label }) => label)).toEqual([
      'What it opens',
      'Receipts',
      'Stopping',
    ]);
  });

  it('was not read: says so, never that they have none, and the rest stands', async () => {
    await show(null, { read: false });
    expect(said()).toContain('Your membership did not load.');
    expect(root.querySelector('a[href^="/pricing"]')).toBeNull();
    expect(said()).toContain('No receipts yet.');
  });
});

describe('changing how it is paid', () => {
  it('asks what it costs, says the answer, and pays with that same answer', async () => {
    subscription.previewSubscriptionTierChange.mockResolvedValue({
      success: true,
      data: PREVIEW,
    });
    subscription.changeSubscriptionTier.mockResolvedValue({
      success: true,
      data: current({ billingInterval: 'year', amountCents: 15000 }),
    });
    await show(current());
    expect(said()).toContain(
      '£150 a year is 17% less: £30 less than twelve months at £15.'
    );
    await press(/^Move to a year$/);
    expect(subscription.previewSubscriptionTierChange).toHaveBeenCalledWith({
      organizationId: 'org-1',
      newTierId: TIER_ID,
      billingInterval: 'year',
    });
    expect(subscription.changeSubscriptionTier).not.toHaveBeenCalled();
    expect(said()).toContain('You pay £142.50 now: £150');
    await press(/^Pay £142\.50 and move to yearly$/);
    expect(subscription.changeSubscriptionTier).toHaveBeenCalledWith({
      organizationId: 'org-1',
      newTierId: TIER_ID,
      billingInterval: 'year',
      prorationDate: PREVIEW.prorationDate,
      newRecurringAmountCents: PREVIEW.newRecurringAmountCents,
      quote: PREVIEW.quote,
    });
    expect(said()).toContain('Soul Path. £150 a year.');
    // Money moved: the receipts are read again.
    expect(subscription.listMembershipInvoices).toHaveBeenCalledTimes(2);
  });

  it('could not be worked out: no way to pay, and it can be asked again', async () => {
    subscription.previewSubscriptionTierChange.mockResolvedValue({
      success: false,
    });
    await show(current());
    await press(/^Move to a year$/);
    expect(said()).toContain('We could not work out the price.');
    expect(buttons(/^Pay /)).toHaveLength(0);
    await press(/^Try again$/);
    expect(subscription.previewSubscriptionTierChange).toHaveBeenCalledTimes(2);
  });

  it('Not now, and Escape, leave it as it was', async () => {
    subscription.previewSubscriptionTierChange.mockReturnValue(NEVER);
    await show(current());
    await press(/^Move to a year$/);
    await press(/^Not now$/);
    expect(await focused()).toBe('Move to a year');
    await press(/^Move to a year$/);
    expect(await focused()).toBe('Pay by the year');
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
    await settle();
    expect(buttons(/^Not now$/)).toHaveLength(0);
    expect(subscription.changeSubscriptionTier).not.toHaveBeenCalled();
  });

  it('sent here from For you to pay by the year: it is asked about at once', async () => {
    subscription.previewSubscriptionTierChange.mockResolvedValue({
      success: true,
      data: PREVIEW,
    });
    await show(current(), { choose: 'year' });
    expect(buttons(/^Pay £142\.50/)).toHaveLength(1);
    expect(await focused()).toBe('Pay by the year');
  });

  it('with several plans, each is there to choose, and theirs is marked', async () => {
    subscription.previewSubscriptionTierChange.mockReturnValue(NEVER);
    await show(current(), { tiers: [SOUL, DEEP] });
    await press(/^See the plans$/);
    expect(root.querySelectorAll('.mb__opt')).toHaveLength(4);
    expect(said()).toContain('Your plan');
    await press(/^Choose, Deep Path, monthly$/);
    expect(subscription.previewSubscriptionTierChange).toHaveBeenCalledWith({
      organizationId: 'org-1',
      newTierId: 'deep',
      billingInterval: 'month',
    });
  });
});

/** Held open until a test lets it land. */
function landsLater(command: ReturnType<typeof vi.fn>) {
  let land: (answer: unknown) => void = () => {};
  command.mockReturnValue(
    new Promise((done) => {
      land = done;
    })
  );
  return async (data: unknown) => {
    land({ success: true, data });
    await settle();
  };
}

describe('while a payment is out', () => {
  it('Not now waits with it, and the page shows the plan that was paid for', async () => {
    subscription.previewSubscriptionTierChange.mockResolvedValue({
      success: true,
      data: PREVIEW,
    });
    const lands = landsLater(subscription.changeSubscriptionTier);
    await show(current());
    await press(/^Move to a year$/);
    await press(/^Pay £142\.50 and move to yearly$/);
    const [notNow] = buttons(/^Not now$/);
    expect(notNow.getAttribute('aria-disabled')).toBe('true');
    await press(/^Not now$/);
    expect(buttons(/^Not now$/)).toHaveLength(1);
    await lands(current({ billingInterval: 'year', amountCents: 15000 }));
    expect(said()).toContain('£150 a year');
    expect(toasts.success).toHaveBeenCalledTimes(1);
    expect(buttons(/^Not now$/)).toHaveLength(0);
  });

  it('a portal’s plan the same', async () => {
    subscription.listOrgCoursePlans.mockResolvedValue([plan()]);
    subscription.previewCoursePlanBillingChange.mockResolvedValue({
      success: true,
      data: {
        ...PREVIEW,
        amountDueCents: 7227,
        newRecurringAmountCents: 8000,
      },
    });
    const lands = landsLater(subscription.changeCoursePlanBilling);
    await show(current());
    await press(/^Move to a year, Bone Deep$/);
    await press(/^Pay £72\.27 and move to yearly$/);
    await press(/^Not now$/);
    expect(buttons(/^Not now$/)).toHaveLength(1);
    await lands(plan({ billingInterval: 'year', amountCents: 8000 }));
    expect(said()).toContain('£80 a year.');
    expect(buttons(/^Not now$/)).toHaveLength(0);
  });
});

describe('stopping', () => {
  it('says what it means first, and only then asks the server', async () => {
    subscription.cancelSubscription.mockResolvedValue({
      success: true,
      data: current({ cancelAtPeriodEnd: true }),
    });
    account.listOrgPurchases.mockResolvedValue([
      {
        id: 'buy-1',
        kind: 'content',
        status: 'completed',
        contentTitle: 'Ceremonial Cacao',
        amountCents: 1999,
        createdAt: '2030-12-10T10:00:00.000Z',
      },
    ]);
    await show(current());
    await press(/^Cancel my membership$/);
    expect(subscription.cancelSubscription).not.toHaveBeenCalled();
    expect(said()).toContain('What you bought stays yours: Ceremonial Cacao.');
    // What closes is the one with the open ring.
    expect(
      root.querySelector('.mb__ticks .mb__o')?.parentElement?.textContent
    ).toContain('close');
    await press(/^Cancel on 14 January 2031$/);
    expect(subscription.cancelSubscription).toHaveBeenCalledWith({
      organizationId: 'org-1',
    });
    expect(await focused()).toBe('Keep my membership');
  });

  it('a payment is due: it says that it ends now, and then they have none', async () => {
    subscription.cancelSubscription.mockResolvedValue({
      success: true,
      data: null,
    });
    await show(current({ status: 'past_due' }));
    expect(said()).toContain('It ends right away, and nothing more is charged');
    await press(/^Cancel my membership$/);
    expect(subscription.cancelSubscription).not.toHaveBeenCalled();
    expect(said()).toContain('The payment that is due is dropped');
    expect(
      root.querySelector('.mb__ticks .mb__o')?.parentElement?.textContent
    ).toContain('close right away');
    expect(said()).not.toContain('stays open until');
    await press(/^End it now$/);
    expect(headings()).not.toContain('Your membership');
    expect(headings()).not.toContain('Stopping');
    // Not on something that went with the plan: on the page, which stays.
    await focused();
    expect(document.activeElement).toBe(root.querySelector('.mb'));
    expect(toasts.add).toHaveBeenCalledExactlyOnceWith({
      title: 'Your membership has ended. You are not charged again.',
      variant: 'neutral',
    });
  });

  it('a payment that went through in that moment: it stays open, and why is said', async () => {
    subscription.cancelSubscription.mockResolvedValue({
      success: true,
      data: current({ status: 'cancelling', cancelAtPeriodEnd: true }),
    });
    await show(current({ status: 'past_due' }));
    await press(/^Cancel my membership$/);
    await press(/^End it now$/);
    expect(toasts.add.mock.calls[0]?.[0]?.title).toBe(
      'Your payment had just gone through, so everything stays open until 14 January 2031. You are not charged again.'
    );
    expect(await focused()).toBe('Keep my membership');
  });

  it('refused: nothing has changed, and it is still open to try again', async () => {
    subscription.cancelSubscription.mockResolvedValue({
      success: false,
      code: 'CONFLICT',
    });
    await show(current());
    await press(/^Cancel my membership$/);
    await press(/^Cancel on /);
    expect(toasts.error.mock.calls).toEqual([[m.membership_refused()]]);
    expect(buttons(/^Cancel on /)).toHaveLength(1);
    expect(said()).toContain('It renews on 14 January 2031.');
  });

  it('not answered, and done all the same: it is read again, and shown as cancelled', async () => {
    subscription.cancelSubscription.mockRejectedValue(new Error('down'));
    subscription.getCurrentSubscription.mockResolvedValue(
      current({ cancelAtPeriodEnd: true })
    );
    await show(current());
    await press(/^Cancel my membership$/);
    await press(/^Cancel on /);
    expect(subscription.getCurrentSubscription).toHaveBeenCalledWith('org-1');
    expect(toasts.error.mock.calls).toEqual([
      [m.pricing_refusal_change_unconfirmed()],
    ]);
    expect(said()).toContain('You cancelled. It ends on 14 January 2031');
    expect(buttons(/^Keep my membership$/)).toHaveLength(1);
  });

  it('not answered, and not read again: what stood stays, and a reload is asked for', async () => {
    subscription.cancelSubscription.mockRejectedValue(new Error('down'));
    subscription.getCurrentSubscription.mockRejectedValue(new Error('down'));
    await show(current());
    await press(/^Cancel my membership$/);
    await press(/^Cancel on /);
    expect(toasts.error.mock.calls).toEqual([
      [m.pricing_refusal_change_unconfirmed_reload()],
    ]);
    expect(said()).toContain('It renews on 14 January 2031.');
  });
});

describe('what it opens', () => {
  it('is their plan’s own list, portals first, counted', async () => {
    await show(current());
    expect(said()).toContain(
      'Two pieces and one portal, for as long as you stay.'
    );
    expect(said()).toContain('The one piece that is free once you join');
    expect(
      [...root.querySelectorAll('.mb__all .cd__t')].map((t) =>
        t.textContent?.trim()
      )
    ).toEqual(['Bone Deep', 'one', 'two']);
    // Neither another way to have it nor "with membership", to a member.
    expect(root.querySelectorAll('.mb__all .cd__how')).toHaveLength(0);
    expect(said()).not.toContain('With membership');
  });

  it('says how far they are in each, and ticks what is finished', async () => {
    const at = { durationSeconds: 600, updatedAt: '2026-12-25T09:00:00.000Z' };
    rows.data = [
      { ...at, contentId: 'one', positionSeconds: 300, completed: false },
      { ...at, contentId: 'two', positionSeconds: 600, completed: true },
    ];
    await show(current());
    rows.data = [];
    const under = (id: string) =>
      root.querySelector(`.mb__all [data-id="${id}"] .cd__m`)?.textContent;
    expect(under('one')).toContain('5 min left');
    expect(
      root.querySelector('.mb__all [data-id="one"] [role=progressbar]')
    ).not.toBeNull();
    expect(under('two')).toContain(m.drawn_finished());
  });

  it('never waits for how far they are in a portal; that comes when it is read', async () => {
    let land: (value: unknown) => void = () => {};
    const held = setsOf();
    const late = {
      now: (name: string) =>
        name === 'activity' ? undefined : held.now(name as 'catalogue'),
      later: () =>
        new Promise((done) => {
          land = done;
        }),
    } as unknown as PlaceSets;
    await show(current(), { sets: late });
    expect(root.querySelectorAll('.mb__all > li')).toHaveLength(3);
    expect(root.querySelector('.mb__all [role=progressbar]')).toBeNull();
    land({
      yours: {
        ok: true,
        value: [{ ...PORTAL, completedPractices: 1, totalPractices: 4 }],
      },
    });
    await settle();
    expect(root.querySelector('.mb__all [role=progressbar]')).not.toBeNull();
    // One of theirs opens inside.
    expect(
      root.querySelector('.mb__all a[href$="/bone-deep/dashboard"]')
    ).not.toBeNull();
  });

  it('says no number when the list was cut short', async () => {
    await show(current(), { sets: setsOf(catalogueOf(PIECES, true)) });
    expect(root.querySelectorAll('.mb__all > li')).toHaveLength(3);
    expect(said()).not.toContain('for as long as you stay');
  });

  it('was not read: that part says so', async () => {
    await show(current(), {
      sets: setsOf({ kinds: { video: { ok: false } } }),
    });
    expect(said()).toContain('What it opens could not be read just now.');
    expect(said()).toContain('It renews on 14 January 2031.');
  });

  it('a long list shows twelve, and the rest at a press', async () => {
    const many = Array.from({ length: 30 }, (_, i) =>
      aPiece(`n${i}`, WITH_PLAN)
    );
    await show(current(), { sets: setsOf(catalogueOf(many)) });
    expect(root.querySelectorAll('.mb__all > li')).toHaveLength(12);
    await press(/^Show 19 more$/);
    expect(root.querySelectorAll('.mb__all > li')).toHaveLength(31);
  });
});

it('every read held back: the page is whole, and says nothing it does not know', async () => {
  subscription.getMembershipCards.mockReturnValue(NEVER);
  subscription.listMembershipInvoices.mockReturnValue(NEVER);
  subscription.listOrgCoursePlans.mockReturnValue(NEVER);
  account.listOrgPurchases.mockReturnValue(NEVER);
  const waits = {
    now: () => undefined,
    later: () => NEVER,
  } as unknown as PlaceSets;
  await show(current(), { sets: waits });
  expect(said()).toContain('Soul Path. £15 a month.');
  expect(said()).not.toContain('No receipts yet.');
  expect(said()).not.toContain('could not');
  if (component) unmount(component);
  root.innerHTML = '';
  await show(null, { sets: waits });
  expect(said()).toContain('£15');
  expect(said()).not.toContain('No receipts yet.');
});

describe('their card and their receipts', () => {
  it('the card was not read: said, and asked for again by itself', async () => {
    subscription.getMembershipCards.mockRejectedValueOnce(new Error('down'));
    await show(current());
    expect(said()).toContain('We could not show your card.');
    await press(/^Try again$/);
    expect(said()).toContain('Visa ending 4242.');
    expect(subscription.listMembershipInvoices).toHaveBeenCalledTimes(1);
  });

  it('receipts were not read: said, and never that there are none', async () => {
    subscription.listMembershipInvoices.mockRejectedValueOnce(
      new Error('down')
    );
    await show(current());
    expect(said()).toContain('We could not load your receipts.');
    expect(said()).not.toContain('No receipts yet.');
  });

  it('one that did not go through says so and has no receipt', async () => {
    const paid = {
      id: 'in-1',
      kind: 'membership',
      planName: 'Soul Path',
      amountCents: 1500,
      status: 'paid',
      createdAt: '2030-12-14T10:00:00.000Z',
      paidAt: null,
      receiptUrl: 'https://invoice.stripe.com/in-1',
    };
    subscription.listMembershipInvoices.mockResolvedValue({
      items: [{ ...paid, id: 'in-2', status: 'open' }, paid],
      nextCursor: null,
    });
    await show(current());
    const [failed, good] = root.querySelectorAll('.mb__rc');
    expect(failed?.textContent).toContain('Did not go through');
    expect(failed?.querySelector('a, button')).toBeNull();
    expect(good?.querySelector('a')?.getAttribute('href')).toBe(
      'https://invoice.stripe.com/in-1'
    );
  });
});

describe('somebody with none', () => {
  it('one plan: what it would open, its price either way, and the way on', async () => {
    await show(null);
    expect(root.querySelector('h1')?.textContent).toBe('Soul Path');
    expect(said()).toContain(
      'Two pieces and one portal, for as long as you stay.'
    );
    expect(said()).toContain('£15 a month');
    const go = () => root.querySelector('a.dr-btn')?.getAttribute('href');
    expect(go()).toBe('/pricing');
    root.querySelector<HTMLInputElement>('input[value="year"]')?.click();
    await settle();
    expect(said()).toContain('£150 a year');
    expect(said()).toContain('That is £12.50 a month, 17% less.');
    expect(go()).toBe('/pricing?billingInterval=year');
    // Nothing renews, so there is no card, and nothing was bought.
    expect(headings()).not.toContain('Your card');
  });

  it('several plans: each with its prices and what it opens', async () => {
    await show(null, { tiers: [DEEP, SOUL] });
    expect(headings().slice(0, 3)).toEqual([
      'Membership',
      'Soul Path',
      'Deep Path',
    ]);
    expect(said()).toContain('£40 a month, or £400 a year.');
    expect(said()).toContain('It opens two pieces and one portal.');
  });

  it('none on sale: says so, and offers nothing', async () => {
    await show(null, { tiers: [] });
    expect(said()).toContain('MARROW has no membership on offer just now.');
    expect(root.querySelector('a[href^="/pricing"]')).toBeNull();
  });

  it('the team is told everything is open already', async () => {
    await show(null, {
      sets: setsOf(catalogueOf(), {
        ok: true,
        value: { ...STANDING.value, team: true },
      }),
    });
    expect(said()).toContain('You are on the team.');
    expect(said()).not.toContain('You are not a member yet.');
  });
});

describe('a portal’s own plan', () => {
  it('is a line of its own, and moves with the preview’s own figures', async () => {
    subscription.listOrgCoursePlans.mockResolvedValue([plan()]);
    subscription.previewCoursePlanBillingChange.mockResolvedValue({
      success: true,
      data: { ...PREVIEW, amountDueCents: 7227, newRecurringAmountCents: 8000 },
    });
    subscription.changeCoursePlanBilling.mockResolvedValue({
      success: true,
      data: plan({ billingInterval: 'year', amountCents: 8000 }),
    });
    await show(null);
    expect(headings()).toContain('Bone Deep');
    expect(said()).toContain('£8 a month. Renews on 30 January 2031.');
    await press(/^Move to a year, Bone Deep$/);
    await press(/^Pay £72\.27 and move to yearly$/);
    expect(subscription.changeCoursePlanBilling).toHaveBeenCalledWith({
      courseSubscriptionId: 'cs-1',
      organizationId: 'org-1',
      billingInterval: 'year',
      prorationDate: PREVIEW.prorationDate,
      newRecurringAmountCents: 8000,
      quote: PREVIEW.quote,
    });
    expect(said()).toContain('£80 a year.');
  });

  it('in dispute says so and not that it renews, and can only be stopped', async () => {
    subscription.listOrgCoursePlans.mockResolvedValue([
      plan({ disputedAt: '2030-12-20T10:00:00.000Z', status: 'past_due' }),
    ]);
    await show(null);
    expect(said()).toContain('A payment for your plan is being looked into.');
    expect(said()).not.toContain('Renews on');
    // No failed payment and no card to put right: that is not what is wrong.
    expect(document.body.querySelector('.mb__due')).toBeNull();
    expect(buttons(/^Cancel, Bone Deep$/)).toHaveLength(1);
    expect(buttons(/^Move to a year, Bone Deep$/)).toHaveLength(0);
    await press(/^Cancel, Bone Deep$/);
    expect(said()).toContain('It ends right away.');
    expect(said()).not.toContain('30 January 2031');
  });

  it('with a payment due: Change card or Cancel, which ends it now and takes it away', async () => {
    const due = plan({ status: 'past_due' });
    subscription.listOrgCoursePlans.mockResolvedValue([due]);
    subscription.cancelCourseSubscription.mockResolvedValue({
      success: true,
      data: { ...due, status: 'cancelled' },
    });
    await show(current());
    await press(/^Cancel, Bone Deep$/);
    expect(said()).toContain('The payment that is due is dropped');
    expect(said()).toContain('Your membership is not changed.');
    await press(/^End it now$/);
    expect(buttons(/Bone Deep/)).toHaveLength(0);
    expect(headings()).not.toContain('Bone Deep');
    expect(toasts.add.mock.calls[0]?.[0]?.title).toBe(
      'Bone Deep has ended. You are not charged again.'
    );
  });

  it('no longer offered says that is why it ends', async () => {
    subscription.listOrgCoursePlans.mockResolvedValue([
      plan({
        cancelAtPeriodEnd: true,
        course: { ...plan().course, offSale: true },
      }),
    ]);
    await show(null);
    expect(said()).toContain(
      'This portal is no longer offered. It stays open until 30 January 2031, and you are not charged again.'
    );
    expect(said()).not.toContain('You cancelled.');
    expect(buttons(/^Keep/)).toHaveLength(0);
  });

  it('is cancelled only after what it means is said', async () => {
    subscription.listOrgCoursePlans.mockResolvedValue([plan()]);
    subscription.cancelCourseSubscription.mockResolvedValue({
      success: true,
      data: plan({ cancelAtPeriodEnd: true, canReactivate: true }),
    });
    await show(current());
    await press(/^Cancel, Bone Deep$/);
    expect(subscription.cancelCourseSubscription).not.toHaveBeenCalled();
    expect(said()).toContain('Your membership is not changed.');
    await press(/^Cancel on 30 January 2031$/);
    expect(said()).toContain('It stays open until 30 January 2031.');
    expect(buttons(/^Keep Bone Deep$/)).toHaveLength(1);
  });

  it('its cancel not answered, and done all the same: read again, and shown so', async () => {
    subscription.listOrgCoursePlans
      .mockResolvedValueOnce([plan()])
      .mockResolvedValueOnce([
        plan({ cancelAtPeriodEnd: true, canReactivate: true }),
      ]);
    subscription.cancelCourseSubscription.mockRejectedValue(new Error('down'));
    await show(current());
    await press(/^Cancel, Bone Deep$/);
    await press(/^Cancel on 30 January 2031$/);
    expect(toasts.error.mock.calls).toEqual([
      [m.pricing_refusal_change_unconfirmed()],
    ]);
    expect(said()).toContain('It stays open until 30 January 2031.');
    expect(buttons(/^Keep Bone Deep$/)).toHaveLength(1);
  });

  it('they could not be read: said, and asked for again by itself', async () => {
    subscription.listOrgCoursePlans
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce([plan()]);
    await show(current());
    expect(said()).toContain('We could not load your portal plans.');
    root
      .querySelector<HTMLAnchorElement>('.dr-quiet a')
      ?.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true })
      );
    await settle();
    expect(headings()).toContain('Bone Deep');
  });
});
