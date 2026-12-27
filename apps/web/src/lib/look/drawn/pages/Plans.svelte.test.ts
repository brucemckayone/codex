/**
 * The plans in the drawn look, in every state: for a visitor, for somebody
 * with a plan and each way it can stand, with one plan and with several, and
 * with each read missing. What a press comes to is tested where it is decided
 * (`$lib/pricing`); here, that each button asks for the one thing it says.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const at = vi.hoisted(() => ({
  url: new URL('http://of-blood-and-bones.lvh.me:3000/pricing'),
}));
const server = vi.hoisted(() => ({
  createSubscriptionCheckoutSession: vi.fn(),
  previewSubscriptionTierChange: vi.fn(),
  changeSubscriptionTier: vi.fn(),
  keepCurrentPlan: vi.fn(),
  reactivateSubscription: vi.fn(),
  resumeSubscription: vi.fn(),
  openBillingPortal: vi.fn(),
  getPricingQuestions: vi.fn(),
}));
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
  invalidate: vi.fn(async () => {}),
  invalidateAll: vi.fn(async () => {}),
  afterNavigate: vi.fn(),
  beforeNavigate: vi.fn(),
}));
vi.mock('$lib/remote/subscription.remote', () => server);
vi.mock('$lib/remote/account.remote', () => ({
  openBillingPortal: server.openBillingPortal,
}));
vi.mock('$lib/remote/pricing-questions.remote', () => ({
  getPricingQuestions: server.getPricingQuestions,
}));
vi.mock('$lib/collections', () => ({
  invalidateCollection: vi.fn(async () => {}),
}));
vi.mock('$lib/piece/join', () => ({ joinSpace: vi.fn() }));
const banner = vi.hoisted(() => ({
  offer: (() => null) as () => {
    title: string;
    subtitle?: string;
    action: { onclick(): void };
  } | null,
}));
vi.mock('$lib/components/layout/DockBanner', async (read) => ({
  ...(await read<object>()),
  offerDockBanner: (offer: typeof banner.offer) => {
    banner.offer = offer;
  },
}));

import type { PlaceSets } from '$lib/org-copy/place-sets';
import type { OrgSetName } from '$lib/org-copy/sets';
import type { JourneyCardView } from '$lib/page-builder';
import type { SubscriptionTier } from '$lib/types';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import { HOLDS_NOTHING } from '../piece';
import type { PlansRead } from '../plans/read';
import Plans from './Plans.svelte';

const tier = (
  id: string,
  priceMonthly: number,
  more: Partial<SubscriptionTier> = {}
) =>
  ({
    id,
    name: id,
    description: `What ${id} is`,
    priceMonthly,
    priceAnnual: priceMonthly * 10,
    sortOrder: priceMonthly,
    isRecommended: false,
    ...more,
  }) as SubscriptionTier;
const SOUL = tier('Soul Path', 1500, { priceAnnual: 14400 });
const SEVERAL = [
  tier('Root', 500),
  tier('Trunk', 1500, { isRecommended: true }),
  tier('Crown', 3000),
];
const portal = (pageId: string, more: Partial<JourneyCardView> = {}) =>
  ({
    pageId,
    slug: pageId,
    title: `Portal ${pageId}`,
    kicker: null,
    tagline: `What ${pageId} is for`,
    courseId: `course-${pageId}`,
    courseSlug: pageId,
    priceCents: null,
    stageCount: 3,
    practiceCount: 4,
    featured: false,
    coverImageUrl: null,
    ...more,
  }) as JourneyCardView;

const holds = (
  tierId: string,
  more: Record<string, unknown> = {}
): PlansRead['currentSubscription'] => ({
  loadError: false,
  data: {
    tierId,
    tier: { name: tierId },
    status: 'active',
    cancelAtPeriodEnd: false,
    currentPeriodEnd: '2027-01-12T00:00:00.000Z',
    billingInterval: 'month',
    pendingTierChange: null,
    ...more,
  },
});
const NOTHING = { data: null, loadError: false };

let page: Record<string, unknown> | null = null;
let root: HTMLElement;

/** The frame's sets, for somebody inside: nothing of theirs, until a test says so. */
const frame = (more: Partial<Record<OrgSetName, unknown>> = {}) => {
  const all: Record<string, unknown> = {
    standing: { ok: true, value: HOLDS_NOTHING },
    activity: { yours: { ok: true, value: [] } },
    ...more,
  };
  return { now: () => undefined, later: async (name: string) => all[name] };
};

async function show(
  more: Partial<PlansRead> = {},
  inside: boolean | ReturnType<typeof frame> = false
) {
  root = document.createElement('div');
  document.body.appendChild(root);
  page = mount(Plans, {
    target: root,
    props: {
      sets: (inside === true ? frame() : inside || null) as PlaceSets | null,
      // A getter stays one, for what changes under the page.
      data: Object.defineProperties(
        {
          org: { id: 'org', slug: 'marrow', name: 'MARROW' },
          tiers: [SOUL],
          currentSubscription: NOTHING,
          isAuthenticated: false,
          enableSubscriptions: true,
          forContent: Promise.resolve(null),
          portals: Promise.resolve([]),
          stats: Promise.resolve(null),
        },
        Object.getOwnPropertyDescriptors(more)
      ) as PlansRead,
    },
  });
  await settle();
}
async function settle() {
  for (let i = 0; i < 8; i++) {
    flushSync();
    await Promise.resolve();
    await new Promise((done) => setTimeout(done, 0));
  }
  flushSync();
}
const text = () => root.textContent?.replace(/\s+/g, ' ') ?? '';
const test = (id: string, from: HTMLElement | Document = document) => [
  ...from.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`),
];
const heart = () => root.querySelector<HTMLElement>('.pn-heart');
const plan = (id: string) =>
  root.querySelector<HTMLElement>(`[data-plan="${id}"]`);
const asked = () =>
  Object.entries(server)
    .filter(
      ([name, fn]) => name !== 'getPricingQuestions' && fn.mock.calls.length
    )
    .map(([name]) => name);
function choose(name: string) {
  const input = [...root.querySelectorAll('label')]
    .find((label) => label.textContent?.trim() === name)
    ?.querySelector('input');
  if (!input) throw new Error(`no choice called ${name}`);
  input.click();
  flushSync();
}

beforeEach(() => {
  at.url = new URL('http://of-blood-and-bones.lvh.me:3000/pricing');
  for (const fn of Object.values(server)) fn.mockReset();
  server.getPricingQuestions.mockResolvedValue([]);
  // Kept on their way: a press shows what was asked, and nothing lands.
  for (const name of [
    'createSubscriptionCheckoutSession',
    'previewSubscriptionTierChange',
    'reactivateSubscription',
    'resumeSubscription',
    'openBillingPortal',
    'keepCurrentPlan',
  ] as const) {
    server[name].mockReturnValue(new Promise(() => {}));
  }
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(async () => {
  if (page) await unmount(page);
  page = null;
  document.body.replaceChildren();
});

describe('for somebody who has no plan', () => {
  it('tells a year, says the price, and asks nothing by itself', async () => {
    await show({ isAuthenticated: true });
    expect(root.querySelector('h1')?.textContent).toBe(m.drawn_plans_stay());
    expect(root.querySelectorAll('.pn-turn')).toHaveLength(5);
    expect(heart()?.querySelector('.pn-price b')?.textContent).toBe('£15');
    expect(text()).toContain('Soul Path, the MARROW membership');
    expect(asked()).toEqual([]);
  });

  it('says the year’s price when that is pressed, and joins on it', async () => {
    await show({ isAuthenticated: true });
    choose(m.drawn_mb_offer_a_year());
    expect(heart()?.querySelector('.pn-price b')?.textContent).toBe('£144');
    test('tier-cta-subscribe')[0]?.click();
    expect(server.createSubscriptionCheckoutSession.mock.calls).toEqual([
      [
        {
          tierId: 'Soul Path',
          billingInterval: 'year',
          organizationId: 'org',
        },
      ],
    ]);
  });

  it('opens one checkout, however often and wherever it is pressed', async () => {
    await show({ isAuthenticated: true, tiers: SEVERAL });
    const [first] = test('tier-cta-subscribe', heart() ?? root);
    first?.click();
    flushSync();
    first?.click();
    test('tier-cta-subscribe', plan('Crown') ?? root)[0]?.click();
    expect(server.createSubscriptionCheckoutSession).toHaveBeenCalledTimes(1);
    expect(first?.getAttribute('aria-disabled')).toBe('true');
    expect(first?.textContent?.trim()).toBe(m.drawn_plans_joining());
  });

  it('says a refusal under the price, with the way on that helps', async () => {
    server.createSubscriptionCheckoutSession.mockResolvedValue({
      success: false,
      code: 'ALREADY_SUBSCRIBED',
      status: 409,
    });
    await show({ isAuthenticated: true });
    test('tier-cta-subscribe')[0]?.click();
    await settle();
    const [no] = test('checkout-refusal', heart() ?? root);
    expect(no?.textContent).toContain('MARROW');
    expect(no?.querySelector('a')?.getAttribute('href')).toBe('/membership');
    [...(no?.querySelectorAll('button') ?? [])].at(-1)?.click();
    flushSync();
    expect(test('checkout-refusal')).toEqual([]);
  });

  it('sends nobody to pay while it is not known what they have', async () => {
    await show({
      isAuthenticated: true,
      currentSubscription: { data: null, loadError: true },
    });
    expect(test('tier-cta-subscribe')).toEqual([]);
    expect(root.querySelectorAll('.pn button.dr-btn')).toHaveLength(0);
    expect(heart()?.textContent).toContain(m.drawn_plans_unknown());
  });

  it('comes back from signing in to the plan that was pressed', async () => {
    at.url = new URL(`${at.url}?tierId=Crown&billingInterval=year`);
    await show({ isAuthenticated: true, tiers: SEVERAL });
    expect(
      server.createSubscriptionCheckoutSession.mock.calls[0]?.[0]
    ).toMatchObject({ tierId: 'Crown', billingInterval: 'year' });
  });

  it('offers joining free to a stranger, and not to somebody inside', async () => {
    await show();
    expect(text()).toContain(m.drawn_plans_free_say());
    if (page) await unmount(page);
    await show({ isAuthenticated: true }, true);
    expect(text()).not.toContain(m.drawn_plans_free_say());
  });

  // Signed in, `?tierId=` opens that plan's checkout as the page loads: joining
  // free must not come back to it.
  it('brings nobody who joins free back to a checkout', async () => {
    at.url = new URL(
      `${at.url}?tierId=Crown&billingInterval=year&for=whispers`
    );
    await show({ tiers: SEVERAL });
    const join = root.querySelector('a[href^="/register"]');
    const back = new URL(
      new URL(join?.getAttribute('href') ?? '', at.url).searchParams.get(
        'redirect'
      ) ?? '',
      at.url
    );
    expect(back.pathname).toBe('/pricing');
    expect(back.search).toBe('?for=whispers');
  });
});

describe('with several plans', () => {
  it('shows the one its creator suggests, and says each of the others whole', async () => {
    await show({ tiers: SEVERAL });
    expect(heart()?.textContent).toContain('Trunk, the MARROW membership');
    expect(heart()?.textContent).toContain(
      m.drawn_plans_first({ org: 'MARROW' })
    );
    expect(plan('Root')?.textContent).toContain('£5 a month, or £50 a year');
    expect(plan('Crown')?.textContent).toContain('What Crown is');
    expect(plan('Trunk')).toBeNull();
  });

  it('puts another in the middle when its name is pressed', async () => {
    await show({ tiers: SEVERAL });
    choose('Crown');
    expect(heart()?.querySelector('.pn-price b')?.textContent).toBe('£30');
    expect(plan('Crown')).toBeNull();
    expect(plan('Trunk')).not.toBeNull();
  });
});

describe('a refusal', () => {
  const REFUSED = { success: false, code: 'INTERNAL', status: 500 };
  const said = () => heart()?.querySelector('.pn-price b')?.textContent;
  const middle = () => heart()?.querySelector('h2')?.textContent;
  const refusal = () => test('checkout-refusal')[0];

  it('back from signing in: the middle is the plan they pressed', async () => {
    at.url = new URL(`${at.url}?tierId=Crown&billingInterval=month`);
    server.createSubscriptionCheckoutSession.mockResolvedValue(REFUSED);
    await show({ isAuthenticated: true, tiers: SEVERAL });
    expect(test('checkout-refusal', heart() ?? root)).toHaveLength(1);
    expect(said()).toBe('£30');
  });

  it('pressed in the list: it comes to the middle with its plan, and Try again asks for that one', async () => {
    server.createSubscriptionCheckoutSession.mockResolvedValue(REFUSED);
    await show({ isAuthenticated: true, tiers: SEVERAL });
    const button = test('tier-cta-subscribe', plan('Crown') ?? root)[0];
    button?.focus();
    button?.click();
    await settle();
    expect(middle()).toBe('Crown, the MARROW membership');
    expect(said()).toBe('£30');
    // The button they pressed went with the plan's line: the keyboard goes on from here.
    expect(document.activeElement).toBe(refusal());

    refusal()?.querySelector('button')?.click();
    await settle();
    expect(
      server.createSubscriptionCheckoutSession.mock.calls.map(
        ([asked]) => asked.tierId
      )
    ).toEqual(['Crown', 'Crown']);
    expect(middle()).toBe('Crown, the MARROW membership');
  });

  it('is not said under another plan they choose, and is there again under its own', async () => {
    server.createSubscriptionCheckoutSession.mockResolvedValue(REFUSED);
    await show({ isAuthenticated: true, tiers: SEVERAL });
    test('tier-cta-subscribe', plan('Crown') ?? root)[0]?.click();
    await settle();
    choose('Root');
    expect(middle()).toBe('Root, the MARROW membership');
    expect(refusal()).toBeUndefined();
    choose('Crown');
    expect(refusal()).toBeDefined();
  });

  it('is said all the same when its plan is no longer sold', async () => {
    server.createSubscriptionCheckoutSession.mockResolvedValue({
      success: false,
      code: 'NOT_FOUND',
      detailsCode: 'TIER_NOT_FOUND',
      status: 404,
    });
    let tiers = $state(SEVERAL);
    await show({
      isAuthenticated: true,
      get tiers() {
        return tiers;
      },
    });
    test('tier-cta-subscribe', plan('Crown') ?? root)[0]?.click();
    await settle();
    // The page reads its plans again, and Crown is not among them.
    tiers = SEVERAL.slice(0, 2);
    await settle();
    expect(middle()).toBe('Trunk, the MARROW membership');
    expect(refusal()?.textContent).toContain(m.pricing_refusal_plan_gone());
    expect(refusal()?.textContent).not.toContain(m.drawn_try_again());
  });
});

describe('for somebody who has one', () => {
  it('begins with theirs, and tells no story', async () => {
    await show(
      {
        isAuthenticated: true,
        tiers: SEVERAL,
        currentSubscription: holds('Root'),
      },
      true
    );
    expect(root.querySelector('h1')?.textContent).toBe(m.drawn_plans_yours());
    expect(root.querySelectorAll('.pn-turn')).toHaveLength(0);
    expect(text()).not.toContain(m.drawn_plans_not_yet());
    expect(heart()?.textContent).toContain('Root, the MARROW membership');
    expect(heart()?.textContent).toContain(m.drawn_plans_is_yours());
    expect(
      test('tier-cta-manage', heart() ?? root)[0]?.getAttribute('href')
    ).toBe('/membership');
  });

  it.each([
    [{ cancelAtPeriodEnd: true }, 'reactivate', 'reactivateSubscription'],
    [{ status: 'past_due' }, 'update-payment', 'openBillingPortal'],
    [{ status: 'paused' }, 'resume', 'resumeSubscription'],
  ] as const)('puts it right by one press, and asks only that: %o', async (more, cta, call) => {
    await show(
      {
        isAuthenticated: true,
        tiers: SEVERAL,
        currentSubscription: holds('Root', more),
      },
      true
    );
    const [press] = test(`tier-cta-${cta}`);
    press?.click();
    press?.click();
    expect(asked()).toEqual([call]);
    expect(server[call]).toHaveBeenCalledTimes(1);
    // The others say what comes first, and have nothing to press.
    expect(plan('Crown')?.querySelector('button')).toBeNull();
  });

  it('asks what another plan costs before anything else, in the dialog', async () => {
    await show(
      {
        isAuthenticated: true,
        tiers: SEVERAL,
        currentSubscription: holds('Root'),
      },
      true
    );
    test('tier-cta-switch', plan('Crown') ?? root)[0]?.click();
    await settle();
    expect(asked()).toEqual(['previewSubscriptionTierChange']);
    expect(document.body.textContent).toContain(
      m.pricing_change_title_upgrade({ plan: 'Crown' })
    );
    // Nothing to confirm until the figures are in.
    expect(test('tier-change-dialog-confirm')).toEqual([]);
  });

  it('shows the figures as they were answered, and sends them back', async () => {
    server.previewSubscriptionTierChange.mockResolvedValue({
      success: true,
      data: {
        amountDueCents: 725,
        prorationLineItems: [{ description: null, amountCents: -175 }],
        newRecurringAmountCents: 3000,
        newRecurringInterval: 'month',
        prorationDate: 77,
        isUpgrade: true,
        takesEffect: 'now',
        currentPeriodEnd: '2027-01-12T00:00:00.000Z',
        billingChange: null,
        replaces: null,
      },
    });
    server.changeSubscriptionTier.mockReturnValue(new Promise(() => {}));
    await show(
      {
        isAuthenticated: true,
        tiers: SEVERAL,
        currentSubscription: holds('Root'),
      },
      true
    );
    test('tier-cta-switch', plan('Crown') ?? root)[0]?.click();
    await settle();
    expect(document.body.textContent).toContain('£7.25');
    expect(document.body.textContent).toContain('−£1.75');
    const [confirm] = test('tier-change-dialog-confirm');
    expect(confirm?.textContent?.trim()).toBe(
      m.pricing_change_confirm_pay({ amount: '£7.25' })
    );
    confirm?.click();
    flushSync();
    confirm?.click();
    expect(server.changeSubscriptionTier.mock.calls).toEqual([
      [
        {
          organizationId: 'org',
          newTierId: 'Crown',
          billingInterval: 'month',
          prorationDate: 77,
          newRecurringAmountCents: 3000,
        },
      ],
    ]);
  });

  it('says a move that waits, and its Keep asks for that alone', async () => {
    await show(
      {
        isAuthenticated: true,
        tiers: SEVERAL,
        currentSubscription: holds('Trunk', {
          pendingTierChange: {
            kind: 'plan',
            tierId: 'Root',
            tierName: 'Root',
            billingInterval: 'month',
            amountCents: 500,
            effectiveAt: '2027-01-12T00:00:00.000Z',
            laterPrice: null,
          },
        }),
      },
      true
    );
    expect(test('plan-move-notice')[0]?.textContent).toContain('Root');
    expect(test('tier-move-badge', plan('Root') ?? root)).toHaveLength(1);
    expect(plan('Root')?.querySelector('button')).toBeNull();
    server.keepCurrentPlan.mockResolvedValue({
      success: false,
      code: 'INTERNAL_ERROR',
      status: 500,
    });
    test('plan-move-keep')[0]?.click();
    await settle();
    expect(asked()).toEqual(['keepCurrentPlan']);
    const [line] = test('plan-move-outcome');
    expect(line?.dataset.outcome).toBe('failed');
    expect(document.activeElement).toBe(line);
  });
});

describe('their own price', () => {
  const price = () =>
    heart()
      ?.querySelector('.pn-price')
      ?.textContent?.replace(/\s+/g, ' ')
      .trim();
  const has = (more: Record<string, unknown>, tiers = [SOUL]) =>
    show(
      {
        isAuthenticated: true,
        tiers,
        currentSubscription: holds('Soul Path', more),
      },
      true
    );

  it('is the year’s for somebody who pays by the year, and so are the others’', async () => {
    await has({ billingInterval: 'year', amountCents: 14400 }, [
      SOUL,
      ...SEVERAL,
    ]);
    expect(heart()?.textContent).toContain(m.drawn_plans_is_yours());
    expect(price()).toBe('£144 a year');
    expect(heart()?.textContent).toContain('That is £12 a month, 20% less.');
    test('tier-cta-switch', plan('Crown') ?? root)[0]?.click();
    await settle();
    expect(
      server.previewSubscriptionTierChange.mock.calls[0]?.[0]
    ).toMatchObject({ billingInterval: 'year' });
  });

  it('is what they pay, and not what the plan costs since', async () => {
    // It went from £12 to £15; theirs moves later.
    await has({ amountCents: 1200 });
    expect(heart()?.textContent).toContain(m.drawn_plans_is_yours());
    expect(price()).toBe('£12 a month');
    // What a year saves is worked out from the list, so it is not said here.
    expect(heart()?.textContent).not.toContain('% less');
  });

  it('is what they pay now while a cheaper plan waits, and not the next bill', async () => {
    await show(
      {
        isAuthenticated: true,
        tiers: SEVERAL,
        currentSubscription: holds('Crown', {
          amountCents: 500,
          heldAmountCents: 2800,
          pendingTierChange: {
            kind: 'plan',
            tierId: 'Root',
            tierName: 'Root',
            amountCents: 450,
            billingInterval: 'month',
            effectiveAt: '2027-01-12T00:00:00.000Z',
            laterPrice: null,
          },
        }),
      },
      true
    );
    expect(price()).toBe('£28 a month');
    // The one it goes to, at what the move says it will be.
    choose('Root');
    expect(price()).toBe('£4.50 a month');
  });

  it('says what they pay beside the price of paying the other way', async () => {
    await has({ amountCents: 1200 });
    choose(m.drawn_mb_offer_a_year());
    expect(price()).toBe('£144 a year');
    expect(heart()?.textContent).not.toContain(m.drawn_plans_is_yours());
    expect(heart()?.textContent).toContain(
      m.drawn_plans_you_pay({ price: '£12 a month' })
    );
  });

  it('is not said when it was not read: only that it is theirs', async () => {
    await has({ amountCents: undefined });
    expect(heart()?.textContent).toContain(m.drawn_plans_is_yours());
    expect(price()).toBeUndefined();
    expect(heart()?.textContent).not.toMatch(/£\d+ a month/);
  });

  it('stands in the list too, once another plan is in the middle', async () => {
    await has({ amountCents: 1200 }, [SOUL, ...SEVERAL]);
    choose('Crown');
    expect(price()).toBe('£30 a month');
    expect(plan('Soul Path')?.textContent).toContain('£12 a month');
    expect(plan('Soul Path')?.textContent).not.toContain('£15');
    expect(plan('Root')?.textContent).toContain('£5 a month, or £50 a year');
  });

  it('opens by the way the address says, whatever theirs is', async () => {
    at.url = new URL(`${at.url}?billingInterval=month`);
    await has({ billingInterval: 'year', amountCents: 14400 });
    expect(price()).toBe('£15 a month');
    expect(heart()?.textContent).toContain(
      m.drawn_plans_you_pay({ price: '£144 a year' })
    );
  });
});

describe('portals that were not read', () => {
  const places = () =>
    ['.pn-gives', '.pn-ways [data-way="portal"]'].map((place) =>
      root.querySelector(place)
    );
  const none = Promise.resolve([]);

  it('are not a space with none: what a plan gives and the ways in say so', async () => {
    await show({ portals: none, portalsFailed: Promise.resolve(true) });
    for (const place of places()) {
      expect(place?.textContent).toContain(m.drawn_gates_failed());
      const again = place?.querySelector('[role="status"] a');
      expect(again?.textContent).toBe(m.drawn_try_again());
    }
    // Nothing is counted, sold or priced on a read that failed.
    expect(root.querySelector('.pn-list')).toBeNull();
    expect(places()[0]?.textContent).toContain(
      m.drawn_plans_gives_all({ plan: 'Soul Path' })
    );
    expect(places()[1]?.textContent).not.toMatch(/£|\d/);
    expect(places()[1]?.querySelector('h3, li, .pn-btn')).toBeNull();
  });

  it.each([
    ['was read', Promise.resolve(false)],
    ['is an older answer', undefined],
  ])('is not said of a space that has none, where that %s', async (_how, portalsFailed) => {
    await show({ portals: none, portalsFailed });
    expect(text()).not.toContain(m.drawn_gates_failed());
    expect(places()[1]).toBeNull();
  });
});

describe('a portal to keep', () => {
  const way = () => root.querySelector('[data-way="portal"]');
  const named = () =>
    [...(way()?.querySelectorAll('li a') ?? [])].map((a) => a.textContent);
  const portals = Promise.resolve([
    portal('one', { priceCents: 3500 }),
    portal('two', { priceCents: 4900 }),
  ]);
  const signedIn = { portals, isAuthenticated: true };

  it('has every price for a visitor', async () => {
    await show({ portals });
    expect(named()).toEqual(['Portal one', 'Portal two']);
    expect(way()?.querySelector('h3')?.textContent).toBe('From £35');
  });

  it('never the price of one they bought, nor of one that is theirs', async () => {
    await show(
      signedIn,
      frame({
        standing: {
          ok: true,
          value: { ...HOLDS_NOTHING, bought: ['course-one'] },
        },
      })
    );
    expect(named()).toEqual(['Portal two']);
    expect(way()?.textContent).not.toContain('£35');
    expect(way()?.querySelector('h3')?.textContent).toBe('£49');
  });

  it('is not there at all when every one is theirs, held or not', async () => {
    await show(
      signedIn,
      frame({
        standing: {
          ok: true,
          value: { ...HOLDS_NOTHING, bought: ['course-one'] },
        },
        activity: {
          yours: {
            ok: true,
            value: [{ pageId: 'two', disputeHold: 'purchase_dispute' }],
          },
        },
      })
    );
    expect(way()).toBeNull();
  });

  it.each([
    ['what they hold', { standing: new Promise(() => {}) }],
    ['their portals', { activity: new Promise(() => {}) }],
  ])('says no price while %s is not known yet, and leads there already', async (_what, sets) => {
    await show(signedIn, frame(sets));
    expect(way()?.textContent).not.toContain('£');
    expect(named()).toEqual([]);
    expect(way()?.querySelector('a')?.getAttribute('href')).toBe(
      '/explore#portals'
    );
  });

  it.each([
    ['what they hold', { standing: { ok: false } }],
    ['their portals', { activity: { yours: { ok: false } } }],
  ])('says no price when %s was not read, and still leads there', async (_what, sets) => {
    await show(signedIn, frame(sets));
    expect(way()?.textContent).not.toContain('£');
    expect(named()).toEqual([]);
    expect(way()?.querySelector('a')?.getAttribute('href')).toBe(
      '/explore#portals'
    );
  });
});

describe('what a plan opens, after the page', () => {
  const gives = {
    'Soul Path': {
      counted: 'six pieces and two portals',
      night: {
        id: 'n',
        slug: 'whispers',
        title: 'Whispers',
        contentType: 'audio' as const,
        thumbnail: null,
        durationSeconds: 600,
        publishedAt: null,
        featured: false,
        categorySlugs: [],
        creator: { id: 'c', name: null },
      },
      week: null,
      month: portal('deep'),
    },
  };
  const first = (when: string) =>
    root.querySelector(`.pn-turn--${when} .pn-first`);

  it('names one thing for the night, and nothing where there is none', async () => {
    await show({ gives: Promise.resolve(gives) });
    expect(first('night')?.textContent).toContain('Whispers');
    expect(first('night')?.querySelector('a')?.getAttribute('href')).toContain(
      'whispers'
    );
    expect(first('week')).toBeNull();
    expect(first('month')?.textContent).toContain('Portal deep');
    expect(first('season')).toBeNull();
    expect(first('year')).toBeNull();
    expect(text()).toContain(
      'Six pieces and two portals, for as long as you stay.'
    );
  });

  it('is never waited for: the price and its button stand without it', async () => {
    await show({ gives: new Promise(() => {}), isAuthenticated: true });
    expect(heart()?.querySelector('.pn-price b')?.textContent).toBe('£15');
    expect(test('tier-cta-subscribe')).toHaveLength(1);
    expect(text()).toContain(m.drawn_plans_gives_all({ plan: 'Soul Path' }));
  });

  it('says nothing of it when it could not be read', async () => {
    await show({ gives: Promise.reject(new Error('down')) });
    expect(root.querySelector('.pn-first')).toBeNull();
    expect(text()).toContain(m.drawn_plans_gives_all({ plan: 'Soul Path' }));
    expect(root.querySelector('.dr-quiet')).toBeNull();
  });
});

describe('what waits under "What you get"', () => {
  const NEVER = new Promise<never>(() => {});
  const waits = () => root.querySelector('.pn-gives .pn-list[aria-hidden]');
  /** The letters a shape stands for, line by line. */
  const letters = (from: Element | null | undefined) =>
    [...(from?.querySelectorAll('p [data-words]') ?? [])].map(
      (shape) => shape.getAttribute('data-words')?.length ?? 0
    );

  // It landed 471 px taller than it waited at 390, over all that is under it.
  it('stands for three portals, each with what it is for and what it holds', async () => {
    await show({ portals: NEVER });
    const rows = [...(waits()?.children ?? [])];
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      const [what, holds] = letters(row);
      expect(what).toBeGreaterThan(80);
      // As many lines as "Portal. Four practices, in three stages." takes at
      // every width it was measured at. At 40 it took one more on a phone.
      expect(holds).toBeGreaterThan(34);
      expect(holds).toBeLessThan(38);
    }
  });

  it('stands for the whole sentence of what is here, and its way on does not wait', async () => {
    await show({ stats: NEVER });
    const here = root.querySelector('.pn-gives .pn-here');
    const [said] = letters(here?.parentElement);
    expect(said).toBeGreaterThan(110);
    expect(here?.querySelector('a')?.getAttribute('href')).toBe('/explore');
    expect(here?.closest('[aria-hidden]')).toBeNull();
  });
});

describe('a payment that is due, or looked into', () => {
  const costs = () =>
    [...root.querySelectorAll('button')].filter((button) =>
      /^tier-cta-(switch|switch-interval|subscribe)$/.test(
        button.dataset.testid ?? ''
      )
    );

  it.each([
    ['is due', { status: 'past_due' }],
    ['is in dispute', { disputedAt: '2026-12-20T00:00:00.000Z' }],
  ])('offers no move that costs while one %s, by the month or the year', async (_what, more) => {
    await show(
      {
        isAuthenticated: true,
        tiers: SEVERAL,
        currentSubscription: holds('Root', more),
      },
      true
    );
    expect(costs()).toEqual([]);
    choose(m.drawn_mb_offer_a_year());
    expect(costs()).toEqual([]);
    expect(asked()).toEqual([]);
  });

  it.each([
    ['is due', { status: 'past_due' }],
    ['is in dispute', { disputedAt: '2026-12-20T00:00:00.000Z' }],
    ['is the last, for it ends', { cancelAtPeriodEnd: true }],
    ['is not', {}],
  ])('holds out another way to pay, or another plan, only when it can be had: one %s', async (what, more) => {
    const can = what === 'is not';
    await show(
      {
        isAuthenticated: true,
        tiers: SEVERAL,
        currentSubscription: holds('Root', { amountCents: 500, ...more }),
      },
      true
    );
    expect(heart()?.textContent?.includes('£50 for a year')).toBe(can);
    expect(text().includes(m.drawn_plans_others_say())).toBe(can);
    // The way to put it right is by their plan, and not again by each other one.
    expect(test('tier-cta-manage')).toHaveLength(1);
  });

  it('says why, once, when it is in dispute', async () => {
    await show(
      {
        isAuthenticated: true,
        currentSubscription: holds('Soul Path', { disputedAt: '2026-12-20' }),
      },
      true
    );
    expect(heart()?.textContent).toContain(m.drawn_plans_disputed());
  });
});

describe('the offer that follows them down', () => {
  /** The window is 900 tall. The price stands at 3000 to 4000, the end at 9000. */
  const PLACES = { 'pn-heart': [3000, 4000], 'pn-end': [9000, 9500] } as const;
  let watched: { look: () => void }[] = [];
  let top = 0;
  /** As a browser's: it tells of a change between two looks, and of nothing between them. */
  class Observer {
    #was: boolean | null = null;
    #el: Element | null = null;
    #floor: number;
    constructor(
      private tell: (entries: { isIntersecting: boolean }[]) => void,
      { rootMargin = '0px' }: { rootMargin?: string } = {}
    ) {
      const margins = rootMargin.split(' ').map(Number.parseFloat);
      this.#floor = margins[2] ?? margins[0] ?? 0;
      watched.push(this);
    }
    observe(el: Element) {
      this.#el = el;
      this.look();
    }
    look() {
      const at = Object.entries(PLACES).find(([name]) =>
        this.#el?.matches(`.${name}, :has(> .${name})`)
      )?.[1];
      if (!at) return;
      const inside = at[1] > top && at[0] < top + 900 + this.#floor;
      if (inside === this.#was) return;
      this.#was = inside;
      this.tell([{ isIntersecting: inside }]);
    }
    disconnect() {
      watched = watched.filter((one) => one !== this);
    }
  }
  const jump = (to: number) => {
    top = to;
    for (const one of [...watched]) one.look();
    flushSync();
  };
  beforeEach(() => {
    watched = [];
    top = 0;
    vi.stubGlobal('IntersectionObserver', Observer);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is there while the price is behind them, and in few words', async () => {
    await show();
    expect(banner.offer()).toBeNull();
    jump(5000);
    expect(banner.offer()).toMatchObject({
      title: 'Soul Path',
      subtitle: '£15 a month',
    });
    jump(8800);
    expect(banner.offer()).toBeNull();
  });

  it('opens no second checkout', async () => {
    await show({ isAuthenticated: true, tiers: SEVERAL });
    jump(5000);
    test('tier-cta-subscribe', plan('Crown') ?? root)[0]?.click();
    flushSync();
    banner.offer()?.action.onclick();
    expect(server.createSubscriptionCheckoutSession).toHaveBeenCalledTimes(1);
  });

  it('is gone when they jump back to the top, past the price', async () => {
    await show();
    jump(5000);
    expect(banner.offer()).not.toBeNull();
    jump(0);
    expect(banner.offer()).toBeNull();
  });
});

describe('what else it reads', () => {
  it('names the plans that have the piece somebody came from', async () => {
    await show({
      tiers: SEVERAL,
      forContent: Promise.resolve({
        title: 'Bone Deep',
        slug: 'bone-deep',
        includedInTierIds: ['Trunk'],
      }),
    });
    const lines = test('tier-content-line').map((el) => el.dataset.includes);
    expect(lines).toEqual(['true', 'false', 'false']);
    expect(test('pricing-for-content-back')[0]?.getAttribute('href')).toBe(
      '/content/bone-deep'
    );
  });

  it('lists the portals that come with the plan, and sells the ones that are sold', async () => {
    await show({
      portals: Promise.resolve([
        portal('held', { includedInTierIds: ['Soul Path'] }),
        portal('sold', { priceCents: 3500 }),
      ]),
    });
    const names = (place: string) =>
      [...root.querySelectorAll(`${place} a[href*="journeys"]`)].map(
        (a) => a.querySelector('h3')?.textContent ?? a.textContent
      );
    expect(names('.pn-gives')).toEqual(['Portal held']);
    expect(names('.pn-ways')).toEqual(['Portal sold']);
    expect(root.querySelector('.pn-ways')?.textContent).toContain('£35');
  });

  it('leaves out what was not read, and stands whole', async () => {
    await show();
    expect(root.querySelector('.pn-list')).toBeNull();
    expect(text()).toContain(m.drawn_plans_gives_all({ plan: 'Soul Path' }));
    expect(text()).not.toContain('here so far');
    expect(text()).not.toContain(m.drawn_plans_keep_say());
  });

  describe('the questions under them', () => {
    const THEIRS = [
      { id: 'a', question: 'May I leave?', answer: 'After a year.', order: 0 },
      { id: 'b', question: 'Is it for me?', answer: 'Come and see.', order: 1 },
    ];
    const OURS = 'Can I cancel anytime?';
    const questions = () =>
      [...root.querySelectorAll('section.pn-ask dt')].map(
        (dt) => dt.textContent
      );

    it('are what the space wrote, and none of ours', async () => {
      server.getPricingQuestions.mockResolvedValue(THEIRS);
      await show();
      expect(questions()).toEqual(['May I leave?', 'Is it for me?']);
      expect(text()).toContain('After a year.');
      expect(text()).not.toContain(OURS);
    });

    it('are ours where it wrote none', async () => {
      await show();
      expect(questions()).toHaveLength(6);
      expect(questions()).toContain(OURS);
    });

    it.each([
      ['they could not be read', () => Promise.resolve(null)],
      [
        'there is no line',
        () => Promise.reject(new TypeError('Failed to fetch')),
      ],
    ])('when %s: none, no heading over nothing, and no place held', async (_, answer) => {
      server.getPricingQuestions.mockImplementation(answer);
      await show();
      expect(root.querySelector('.pn-ask')).toBeNull();
      expect(text()).not.toContain(m.drawn_plans_ask());
      expect(text()).not.toContain(OURS);
      // The rest of the page is there all the same.
      expect(heart()).not.toBeNull();
      expect(root.querySelector('.pn-ways')).not.toBeNull();
    });

    it('while the answer is out their place is held, and nothing of ours is said', async () => {
      const { promise, resolve } = Promise.withResolvers<typeof THEIRS>();
      server.getPricingQuestions.mockReturnValue(promise);
      await show();
      expect(root.querySelectorAll('div.pn-ask dt')).toHaveLength(6);
      expect(root.querySelector('.pn-ask')?.getAttribute('aria-hidden')).toBe(
        'true'
      );
      expect(text()).not.toContain(OURS);
      expect(text()).not.toContain(m.drawn_plans_ask());
      resolve(THEIRS);
      await vi.waitFor(() =>
        expect(questions()).toEqual(['May I leave?', 'Is it for me?'])
      );
      expect(root.querySelector('div.pn-ask')).toBeNull();
    });

    it('wait in bones as long as ours, which most often land there', async () => {
      const lengths = (tag: 'dt' | 'dd') =>
        [...root.querySelectorAll(`.pn-ask ${tag}`)].map(
          (line) =>
            (
              line.querySelector('[data-words]')?.getAttribute('data-words') ??
              line.textContent ??
              ''
            ).length
        );
      const { promise, resolve } = Promise.withResolvers<typeof THEIRS>();
      server.getPricingQuestions.mockReturnValue(promise);
      await show();
      const bones = [...lengths('dt'), ...lengths('dd')];
      resolve([]);
      await vi.waitFor(() => expect(questions()).toHaveLength(6));
      const ours = [...lengths('dt'), ...lengths('dd')];
      expect(bones).toHaveLength(ours.length);
      // A bone ends at a whole letter, so it may be one short.
      for (const [i, length] of ours.entries()) {
        expect(length - (bones[i] ?? 0)).toBeOneOf([0, 1]);
      }
    });

    it('are plain text, whatever they hold', async () => {
      const words = '<img src=x onerror=alert(1)> Is it for me?';
      server.getPricingQuestions.mockResolvedValue([
        { id: 'a', question: words, answer: words, order: 0 },
      ]);
      await show();
      expect(questions()).toEqual([words]);
      expect(root.querySelector('.pn-ask img')).toBeNull();
    });

    it('are asked for once, by the space’s address, and not again for the other way to pay', async () => {
      server.getPricingQuestions.mockResolvedValue(THEIRS);
      await show();
      choose(m.drawn_mb_offer_a_year());
      await settle();
      expect(questions()).toHaveLength(2);
      expect(server.getPricingQuestions).toHaveBeenCalledExactlyOnceWith(
        'marrow'
      );
    });
  });

  it('says the plans were not read, and not that there are none', async () => {
    await show({ tiers: [], tiersFailed: true });
    expect(text()).toContain(m.drawn_plans_unread());
    expect(text()).not.toContain(m.drawn_plans_none());
    expect(
      root.querySelector('#price a')?.hasAttribute('data-sveltekit-reload')
    ).toBe(true);
  });

  it('says so when there is no plan, and when plans are switched off', async () => {
    await show({ tiers: [] });
    expect(text()).toContain(m.drawn_plans_none());
    expect(heart()).toBeNull();
    if (page) await unmount(page);
    document.body.replaceChildren();
    await show({ enableSubscriptions: false });
    expect(root.querySelector('h1')?.textContent).toBe(
      m.drawn_plans_off({ org: 'MARROW' })
    );
    expect(heart()).toBeNull();
  });
});
