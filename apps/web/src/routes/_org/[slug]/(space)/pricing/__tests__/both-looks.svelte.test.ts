/**
 * Pricing, today's and drawn: the same person, the same press, the same
 * question to the server, word for word. Both are mounted as they are, with the
 * commands stood in for; nothing here reaches Stripe.
 *
 * And what the page asks by itself: opened with a plan (`?tierId=`) by somebody
 * signed in, both start that plan's checkout as they load, once. It is the way
 * back from signing in. Nobody opens that address for real.
 */
import type { Component } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { PlaceSets } from '$lib/org-copy/place-sets';
import type { SubscriptionTier, TierChangePreview } from '$lib/types';
import { formatSentenceDate } from '$lib/utils/format';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const at = vi.hoisted(() => ({
  url: new URL('https://space.test/pricing'),
  state: {} as Record<string, unknown>,
  /** What the address bar was changed to, and whether they had left by then. */
  shown: [] as { address: string; left: boolean }[],
}));
const asked = vi.hoisted(() => [] as [string, unknown][]);
const answers = vi.hoisted(() => ({}) as Record<string, unknown>);
const stub = vi.hoisted(() => (name: string) => (input: unknown) => {
  asked.push([name, input]);
  // Nothing lands unless a test says what: only what was asked is looked at.
  return name in answers
    ? Promise.resolve(answers[name])
    : new Promise(() => {});
});
vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return at.url;
    },
    get state() {
      return at.state;
    },
    data: {},
  },
}));
vi.mock('$app/navigation', () => ({
  goto: vi.fn(),
  invalidate: vi.fn(async () => {}),
  invalidateAll: vi.fn(async () => {}),
  afterNavigate: vi.fn(),
  beforeNavigate: vi.fn(),
  // As Kit's own: the address bar changes, and the page's address does not. The
  // step in history keeps the old one, and Back to it opens that.
  replaceState: (address: string, state: Record<string, unknown>) => {
    at.shown.push({ address, left: window.location.hash !== '' });
    at.state = state;
  },
}));
vi.mock('$lib/remote/subscription.remote', () => ({
  createSubscriptionCheckoutSession: stub('checkout'),
  previewSubscriptionTierChange: stub('preview'),
  changeSubscriptionTier: stub('change'),
  keepCurrentPlan: stub('keep'),
  reactivateSubscription: stub('reactivate'),
  resumeSubscription: stub('resume'),
}));
vi.mock('$lib/remote/account.remote', () => ({
  openBillingPortal: stub('billing portal'),
}));
vi.mock('$lib/remote/branding.remote', () => ({
  getPricingFaq: async () => [],
}));
vi.mock('$lib/collections', () => ({
  invalidateCollection: vi.fn(async () => {}),
}));
vi.mock('$lib/piece/join', () => ({ joinSpace: vi.fn() }));

import Drawn from '$lib/look/drawn/pages/Plans.svelte';
import Today from '../+page.svelte';

const ENDS = '2027-01-12T00:00:00.000Z';
const tier = (id: string, name: string, priceMonthly: number) =>
  ({
    id,
    name,
    description: null,
    sortOrder: priceMonthly,
    priceMonthly,
    priceAnnual: priceMonthly * 10,
    isRecommended: name === 'Trunk',
  }) as SubscriptionTier;
const TIERS = [
  tier('t-root', 'Root', 500),
  tier('t-trunk', 'Trunk', 1500),
  tier('t-crown', 'Crown', 3000),
];
const holds = (tierId: string, more: Record<string, unknown> = {}) => ({
  loadError: false,
  data: {
    tierId,
    tier: { name: TIERS.find(({ id }) => id === tierId)?.name },
    status: 'active',
    cancelAtPeriodEnd: false,
    currentPeriodEnd: ENDS,
    billingInterval: 'month',
    pendingTierChange: null,
    ...more,
  },
});
const MOVING = holds('t-trunk', {
  pendingTierChange: {
    kind: 'plan',
    tierId: 't-root',
    tierName: 'Root',
    amountCents: 500,
    billingInterval: 'month',
    effectiveAt: ENDS,
    laterPrice: null,
  },
});
const preview = (more: Partial<TierChangePreview> = {}) => ({
  success: true,
  data: {
    amountDueCents: 11250,
    prorationLineItems: [],
    newRecurringAmountCents: 15000,
    newRecurringInterval: 'year',
    prorationDate: 1766700000,
    isUpgrade: false,
    takesEffect: 'now',
    currentPeriodEnd: '2027-12-26T00:00:00.000Z',
    quote: 'q-1',
    billingChange: null,
    replaces: null,
    ...more,
  } satisfies TierChangePreview,
});

const LOOKS = ['today', 'drawn'] as const;
type Look = (typeof LOOKS)[number];
let mounted: Record<string, unknown> | null = null;

async function open(
  look: Look,
  currentSubscription: unknown = { data: null, loadError: false },
  isAuthenticated = true
) {
  const data = {
    org: { id: 'org-1', slug: 'space', name: 'Hollow Oak' },
    tiers: TIERS,
    tiersFailed: false,
    currentSubscription,
    isAuthenticated,
    enableSubscriptions: true,
    contentPreview: Promise.resolve([]),
    portals: Promise.resolve([]),
    stats: Promise.resolve(null),
    forContent: Promise.resolve(null),
  };
  const sets: Pick<PlaceSets, 'later'> = { later: async () => undefined };
  mounted = mount((look === 'today' ? Today : Drawn) as Component<never>, {
    target: document.body,
    props: (look === 'today' ? { data } : { data, sets }) as never,
  });
  await settle();
}
async function shut() {
  if (mounted) await unmount(mounted);
  mounted = null;
  document.body.replaceChildren();
}
async function settle() {
  for (let i = 0; i < 6; i++) {
    flushSync();
    await new Promise((done) => setTimeout(done, 0));
  }
  flushSync();
}
/** One plan's own part of the page: its card today; the middle, or its line, drawn. */
function partOf(look: Look, plan: string): HTMLElement {
  const parts =
    look === 'today'
      ? document.querySelectorAll<HTMLElement>('article.card')
      : document.querySelectorAll<HTMLElement>('.pn-heart, [data-plan]');
  const part = [...parts].find((el) =>
    [...el.querySelectorAll('h2, h3')].some((name) =>
      name.textContent?.trim().startsWith(plan)
    )
  );
  if (!part) throw new Error(`${look}: no part for ${plan}`);
  return part;
}
async function press(id: string, from: HTMLElement | Document = document) {
  const button = from.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  if (!button) throw new Error(`nothing to press: ${id}`);
  button.click();
  await settle();
}
/** By the year: a button today, a choice drawn. */
async function byTheYear(look: Look) {
  const year =
    look === 'today'
      ? document.querySelectorAll<HTMLElement>('.toggle-option')[1]
      : document.querySelector<HTMLElement>('.pn-by input[value="year"]');
  year?.click();
  await settle();
}
/** What each look asked for the same doing. */
async function both(doing: (look: Look) => Promise<void>) {
  const said: Record<Look, [string, unknown][]> = { today: [], drawn: [] };
  for (const look of LOOKS) {
    asked.length = 0;
    // Each comes to it afresh, and not by Back.
    at.state = {};
    await doing(look);
    said[look] = [...asked];
    await shut();
  }
  return said;
}

beforeEach(() => {
  at.url = new URL('https://space.test/pricing');
  at.state = {};
  at.shown = [];
  window.location.hash = '';
  asked.length = 0;
  for (const name of Object.keys(answers)) delete answers[name];
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(shut);

describe('the same press asks the same', () => {
  test.each([
    ['join, by the month', undefined, 'Trunk', 'tier-cta-subscribe', false],
    ['join, by the year', undefined, 'Crown', 'tier-cta-subscribe', true],
    [
      'reactivate',
      holds('t-root', { cancelAtPeriodEnd: true }),
      'Root',
      'tier-cta-reactivate',
      false,
    ],
    [
      'update the payment',
      holds('t-root', { status: 'past_due' }),
      'Root',
      'tier-cta-update-payment',
      false,
    ],
    [
      'resume',
      holds('t-root', { status: 'paused' }),
      'Root',
      'tier-cta-resume',
      false,
    ],
    ['a dearer plan', holds('t-root'), 'Crown', 'tier-cta-switch', false],
    ['a cheaper plan', holds('t-crown'), 'Root', 'tier-cta-switch', false],
    [
      'their own by the year',
      holds('t-root'),
      'Root',
      'tier-cta-switch-interval',
      true,
    ],
    ['keep, from the notice', MOVING, null, 'plan-move-keep', false],
  ] as const)('%s', async (_what, holding, plan, id, yearly) => {
    const said = await both(async (look) => {
      await open(look, holding);
      if (yearly) await byTheYear(look);
      await press(id, plan ? partOf(look, plan) : document);
    });
    expect(said.today).toHaveLength(1);
    expect(said.drawn).toEqual(said.today);
  });

  test('a confirm sends back the same figures', async () => {
    answers.preview = preview();
    const said = await both(async (look) => {
      await open(look, holds('t-trunk'));
      await byTheYear(look);
      await press('tier-cta-switch-interval', partOf(look, 'Trunk'));
      await press('tier-change-dialog-confirm');
    });
    expect(said.today.map(([name]) => name)).toEqual(['preview', 'change']);
    expect(said.drawn).toEqual(said.today);
  });

  test('a dearer plan while a move waits: kept first, then priced', async () => {
    answers.keep = { success: true, data: holds('t-trunk').data };
    const said = await both(async (look) => {
      await open(look, MOVING);
      await press('tier-cta-switch', partOf(look, 'Crown'));
      await press('tier-change-dialog-continue');
    });
    expect(said.today.map(([name]) => name)).toEqual(['keep', 'preview']);
    expect(said.drawn).toEqual(said.today);
  });
});

test('a year instead of a month: the sum and the date are said before it is confirmed', async () => {
  answers.preview = preview();
  await open('drawn', holds('t-trunk'));
  await byTheYear('drawn');
  await press('tier-cta-switch-interval', partOf('drawn', 'Trunk'));
  const said = document.body.textContent ?? '';
  expect(said).toContain('£112.50');
  expect(said).toContain(m.pricing_change_then_year({ price: '£150.00' }));
  expect(said).toContain(
    m.pricing_change_starting({
      date: formatSentenceDate('2027-12-26T00:00:00.000Z'),
    })
  );
  expect(
    document
      .querySelector('[data-testid="tier-change-dialog-confirm"]')
      ?.textContent?.trim()
  ).toBe(m.pricing_change_confirm_pay({ amount: '£112.50' }));
  expect(asked.map(([name]) => name)).not.toContain('change');
});

describe('a checkout that does not go on', () => {
  test.each(
    LOOKS
  )('%s: no answer frees the button, and Try again asks the same', async (look) => {
    await open(look);
    answers.checkout = Promise.reject(new TypeError('Failed to fetch'));
    await press('tier-cta-subscribe', partOf(look, 'Trunk'));
    expect(asked).toHaveLength(1);
    answers.checkout = new Promise(() => {});
    const again = [...document.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === m.drawn_try_again()
    );
    expect(again?.disabled).toBe(false);
    again?.click();
    await settle();
    expect(asked).toHaveLength(2);
    expect(asked[1]).toEqual(asked[0]);
  });
});

describe('back from Stripe, on a page the browser kept whole', () => {
  const shown = (persisted: boolean) =>
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }));

  test.each(
    LOOKS
  )('%s: the button that sent them there is free again', async (look) => {
    await open(look);
    // Leaving is a hash here, so that jsdom can follow it.
    answers.checkout = { success: true, sessionUrl: '#stripe' };
    const join = () => press('tier-cta-subscribe', partOf(look, 'Trunk'));
    await join();
    expect(window.location.hash).toBe('#stripe');
    await join();
    expect(asked).toHaveLength(1);

    // The page as it first opens says the same event, and changes nothing.
    shown(false);
    await join();
    expect(asked).toHaveLength(1);

    shown(true);
    await settle();
    await join();
    expect(asked).toHaveLength(2);
    window.location.hash = '';
  });
});

describe('opened with a plan in the address', () => {
  const opened = (holding?: unknown, signedIn = true) =>
    both((look) => open(look, holding, signedIn));

  test('signed in: that plan’s checkout, by itself and once', async () => {
    at.url = new URL(
      'https://space.test/pricing?tierId=t-crown&billingInterval=year'
    );
    const said = await opened();
    expect(said.today).toEqual([
      [
        'checkout',
        {
          tierId: 't-crown',
          billingInterval: 'year',
          organizationId: 'org-1',
        },
      ],
    ]);
    expect(said.drawn).toEqual(said.today);
  });

  test('signed in, with a plan already: the same as today, and the server refuses it', async () => {
    at.url = new URL('https://space.test/pricing?tierId=t-crown');
    answers.checkout = {
      success: false,
      code: 'ALREADY_SUBSCRIBED',
      status: 409,
    };
    const said = await opened(holds('t-root'));
    expect(said.today.map(([name]) => name)).toEqual(['checkout']);
    expect(said.drawn).toEqual(said.today);
  });

  test.each([
    ['signed out', '?tierId=t-crown', undefined, false],
    ['a plan that is no longer sold', '?tierId=gone', undefined, true],
    [
      'what they hold was not read',
      '?tierId=t-crown',
      { data: null, loadError: true },
      true,
    ],
    ['no plan in it', '', undefined, true],
    ['only how they would pay', '?billingInterval=year', undefined, true],
  ])('asks nothing: %s', async (_what, search, holding, signedIn) => {
    at.url = new URL(`https://space.test/pricing${search}`);
    expect(await opened(holding, signedIn)).toEqual({ today: [], drawn: [] });
  });

  describe.each(LOOKS)('%s: is acted on once', (look) => {
    const once = async (answer: () => unknown) => {
      at.url = new URL(
        'https://space.test/pricing?tierId=t-crown&billingInterval=year&for=salt-roads'
      );
      // Asked for as the page opens, so the answer is ready before it.
      const said = answer();
      if (said instanceof Promise) said.catch(() => {});
      answers.checkout = said;
      await open(look);
      expect(asked).toHaveLength(1);
      // How they would pay and the piece they came from open nothing: they stay.
      expect(at.shown).toEqual([
        {
          address: '/pricing?billingInterval=year&for=salt-roads',
          left: false,
        },
      ]);
    };

    test.each([
      ['it goes on', () => ({ success: true, sessionUrl: '#stripe' })],
      [
        'it is refused',
        () => ({ success: false, code: 'INTERNAL_ERROR', status: 500 }),
      ],
      [
        'no answer came',
        () => Promise.reject(new TypeError('Failed to fetch')),
      ],
    ])('%s: and the plan is out of the address', async (_what, answer) => {
      await once(answer);

      // Another page, and Back to this step of history.
      await shut();
      await open(look);
      expect(asked).toHaveLength(1);
    });

    test('it goes on: the address is right before they leave', async () => {
      await once(() => ({ success: true, sessionUrl: '#stripe' }));
      expect(window.location.hash).toBe('#stripe');
    });
  });

  test.each(
    LOOKS
  )('%s: a press with no plan in the address leaves the address alone', async (look) => {
    answers.checkout = { success: true, sessionUrl: '#stripe' };
    await open(look);
    await press('tier-cta-subscribe', partOf(look, 'Trunk'));
    expect(asked).toHaveLength(1);
    expect(at.shown).toEqual([]);
  });
});
