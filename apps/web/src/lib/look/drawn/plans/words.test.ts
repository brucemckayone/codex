import { describe, expect, it } from 'vitest';
import type { JourneyCardView } from '$lib/page-builder';
import type { PlanAct } from '$lib/pricing/plan-state';
import type { PendingTierChange, SubscriptionTier } from '$lib/types';
import { formatSentenceDate } from '$lib/utils/format';
import * as m from '$paraglide/messages';
import {
  actWords,
  bothPrices,
  fromPrice,
  givesWords,
  portalsSold,
  portalsWith,
  portalWords,
  priceOf,
  standsWords,
  whatIsHere,
  whatItIs,
} from './words';

const plan = (more: Partial<SubscriptionTier> = {}) =>
  ({
    id: 'soul',
    name: 'Soul Path',
    priceMonthly: 1500,
    priceAnnual: 14400,
    ...more,
  }) as SubscriptionTier;
const portal = (pageId: string, more: Partial<JourneyCardView> = {}) =>
  ({
    pageId,
    title: pageId,
    priceCents: null,
    stageCount: 3,
    practiceCount: 4,
    ...more,
  }) as JourneyCardView;
const move = (more: Partial<PendingTierChange> = {}): PendingTierChange => ({
  kind: 'plan',
  tierId: 'soul',
  tierName: 'Soul Path',
  amountCents: 1500,
  billingInterval: 'month',
  effectiveAt: '2027-01-12T00:00:00.000Z',
  laterPrice: null,
  ...more,
});
const date = formatSentenceDate('2027-01-12T00:00:00.000Z');

describe('a plan’s price', () => {
  it('is said with the other way to pay, and what a year saves', () => {
    expect(priceOf(plan(), 'month')).toEqual({
      sum: '£15',
      per: 'a month',
      or: 'Or £144 for a year, 20% less.',
    });
    expect(priceOf(plan(), 'year')).toEqual({
      sum: '£144',
      per: 'a year',
      or: 'That is £12 a month, 20% less.',
    });
  });

  it('never says a saving there is not', () => {
    const level = plan({ priceAnnual: 18000 });
    expect(priceOf(level, 'month').or).toBe('Or £180 for a year.');
    expect(priceOf(level, 'year').or).toBeNull();
  });

  it('leaves a year out where there is none', () => {
    const monthly = plan({ priceAnnual: 0 });
    expect(priceOf(monthly, 'month').or).toBeNull();
    expect(bothPrices(monthly)).toBe('£15 a month');
    expect(bothPrices(plan())).toBe('£15 a month, or £144 a year');
  });
});

describe('what the page is about', () => {
  it('names the one plan with its prices', () => {
    expect(whatItIs([plan()], 'MARROW')).toEqual([
      'Soul Path, the MARROW membership.',
      '£15 a month, or £144 a year.',
    ]);
  });

  it('counts several, from the least', () => {
    const several = [plan({ priceMonthly: 3000 }), plan(), plan()];
    expect(whatItIs(several, 'MARROW')).toEqual([
      'Three ways to stay, from £15 a month.',
    ]);
    expect(whatItIs([], 'MARROW')).toEqual([]);
  });
});

describe('the portals', () => {
  const both = portal('both', {
    priceCents: 4900,
    includedInTierIds: ['soul'],
  });
  const portals = [
    both,
    portal('sold', { priceCents: 3500 }),
    portal('members', { includedInTierIds: ['soul', 'other'] }),
    portal('unknown'),
  ];

  it('come with the plan that has them, and with no other', () => {
    const ids = (tier: string) =>
      portalsWith(portals, tier).map((one) => one.pageId);
    expect(ids('soul')).toEqual(['both', 'members']);
    expect(ids('other')).toEqual(['members']);
    expect(ids('nobody')).toEqual([]);
  });

  it('are sold from the least, and one a plan has is sold too', () => {
    const sold = portalsSold(portals);
    expect(sold.map((one) => one.pageId)).toEqual(['sold', 'both']);
    expect(fromPrice(sold)).toBe('From £35');
    expect(fromPrice([both as { priceCents: number }])).toBe('£49');
    expect(fromPrice([])).toBeNull();
  });

  it('are counted with the pieces, and nothing is when that is not known', () => {
    expect(givesWords('Soul Path', 'six pieces and two portals')).toBe(
      'Six pieces and two portals, for as long as you stay.'
    );
    expect(givesWords('Soul Path', '')).toBe(
      m.drawn_plans_gives_all({ plan: 'Soul Path' })
    );
  });

  it('say what they hold, when they hold anything', () => {
    expect(portalWords(portal('a'))).toMatch(/^Portal\. Four practices/);
    expect(portalWords(portal('a', { stageCount: 0 }))).toBe('Portal.');
  });
});

describe('what is here', () => {
  const stats = (
    video: number,
    audio: number,
    written: number,
    topics: string[] = []
  ) => ({
    content: { total: video + audio + written, video, audio, written },
    categories: topics.map((name) => ({ name })),
  });

  it('counts each kind there is', () => {
    expect(whatIsHere(stats(12, 1, 0))).toBe(
      '12 films and one recording are here so far.'
    );
    expect(whatIsHere(stats(6, 0, 0, ['Breath', 'Grief']))).toBe(
      'Six films are here so far, on Breath and Grief.'
    );
  });

  it('says nothing when it was not read, or there is too little to count', () => {
    expect(whatIsHere(null)).toBeNull();
    expect(whatIsHere(stats(0, 0, 0))).toBeNull();
    expect(whatIsHere(stats(3, 1, 1))).toBeNull();
  });
});

describe('where a plan stands', () => {
  const ends = '2027-01-12T00:00:00.000Z';

  it('is said in a few words, and not at all of a plan that is nothing to them', () => {
    expect(standsWords({ label: null, move: null }, null)).toBeNull();
    expect(standsWords({ label: 'active', move: null }, ends)).toBe(
      m.drawn_plans_is_yours()
    );
    expect(standsWords({ label: 'cancelling', move: null }, ends)).toContain(
      '2027'
    );
    expect(standsWords({ label: 'cancelling', move: null }, null)).toBe(
      m.subscription_status_cancelling()
    );
    expect(standsWords({ label: 'moving', move: move() }, ends)).toBe(
      m.pricing_move_from({ date })
    );
    expect(
      standsWords({ label: 'moving', move: move({ kind: 'billing' }) }, ends)
    ).toBe(m.pricing_billing_from_month({ date }));
  });
});

describe('the words on its button', () => {
  const words = (act: PlanAct, only = true, by: 'month' | 'year' = 'month') =>
    actWords({ act }, 'Soul Path', by, only);

  it('names the plan where there is more than one', () => {
    expect(words({ kind: 'subscribe' })).toEqual({
      press: m.membership_become(),
    });
    expect(words({ kind: 'subscribe' }, false)).toEqual({
      press: 'Join Soul Path',
    });
  });

  it('keeps a plan that was cancelled by the name Your membership has for it', () => {
    expect(words({ kind: 'reactivate' })).toEqual({
      press: m.membership_keep(),
    });
  });

  it('is called as the dialog it opens', () => {
    expect(words({ kind: 'switch', way: 'up' })).toEqual({
      press: m.pricing_change_title_upgrade({ plan: 'Soul Path' }),
    });
    for (const way of ['down', 'same'] as const) {
      expect(words({ kind: 'switch', way })).toEqual({
        press: m.pricing_change_title_switch({ plan: 'Soul Path' }),
      });
    }
    expect(words({ kind: 'switch-interval' }, true, 'year')).toEqual({
      press: m.pricing_change_title_billing_year(),
    });
  });

  it.each([
    [{ kind: 'reactivate-first' }, m.drawn_plans_keep_first()],
    [{ kind: 'blocked' }, m.drawn_plans_blocked()],
  ] as [
    PlanAct,
    string,
  ][])('is said, with nothing to press: %o', (act, said) => {
    expect(words(act)).toEqual({ said });
  });

  it('offers no move while a payment for their plan is looked into', () => {
    const held = (act: PlanAct) =>
      actWords({ act }, 'Soul Path', 'year', true, true);
    const said = { said: m.drawn_plans_disputed_short() };
    expect(held({ kind: 'switch', way: 'down' })).toEqual(said);
    expect(held({ kind: 'switch-interval' })).toEqual(said);
    expect(held({ kind: 'update-payment' })).toEqual({
      press: m.pricing_update_payment(),
    });
  });

  it('is nothing where its label has said it: theirs, and one that waits', () => {
    expect(words({ kind: 'current' })).toBeNull();
    expect(words({ kind: 'moving' })).toBeNull();
  });
});
