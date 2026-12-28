/**
 * What the plans page says of a plan: its price, what comes with it, where it
 * stands, and the words on its button. Pure: the prices are the app's
 * (`$lib/pricing/offer`), and so is every standing (`plan-state`).
 */
import { enoughToCount } from '$lib/front/enough';
import { andList } from '$lib/membership/and-list';
import { priceWords } from '$lib/membership/plan';
import type { JourneyCardView } from '$lib/page-builder';
import {
  type BillingInterval,
  savingsPercent,
  tierPrice,
} from '$lib/pricing/offer';
import type { PlanState } from '$lib/pricing/plan-state';
import type { Standing } from '$lib/pricing/standing.svelte';
import type { SubscriptionTier } from '$lib/types';
import {
  formatDate,
  formatPriceSaid,
  formatSentenceDate,
} from '$lib/utils/format';
import * as m from '$paraglide/messages';
import { isOn } from '../plan-holds';
import { capital, countOf, holdsWords, numberWord } from '../say';

/** "£15", "a month", and the other way to pay, with what a year saves. */
export function priceOf(
  tier: SubscriptionTier,
  by: BillingInterval
): { sum: string; per: string; or: string | null } {
  const sum = formatPriceSaid(tierPrice(tier, by));
  const saves = savingsPercent(tier);
  const percent = String(saves);
  if (by === 'year') {
    const month = formatPriceSaid(Math.round(tier.priceAnnual / 12));
    return {
      sum,
      per: m.drawn_mb_offer_a_year(),
      or: saves > 0 ? m.drawn_mb_offer_as_month({ month, percent }) : null,
    };
  }
  const year = formatPriceSaid(tier.priceAnnual);
  return {
    sum,
    per: m.drawn_mb_offer_a_month(),
    or:
      tier.priceAnnual <= 0
        ? null
        : saves > 0
          ? m.drawn_mb_offer_or_year({ year, percent })
          : m.drawn_mb_offer_or_year_plain({ year }),
  };
}

type Held = Pick<Standing, 'billingInterval' | 'paysCents'>;

/** "£12 a month": what they pay, in Membership's own words for it; null when it is not known. */
export const theirPrice = ({
  billingInterval,
  paysCents,
}: Held): string | null =>
  billingInterval === null || paysCents === null
    ? null
    : priceWords(paysCents, billingInterval, formatPriceSaid);

/**
 * What a plan costs this person, by the month or by the year. Theirs is what
 * they pay, which need not be the list's price: somebody who joined before it
 * went up pays the old one for a while. Null where that is not known, and never
 * the list's in its place. A plan a move goes to costs what the move says; every
 * other one, and theirs paid the other way, what they would pay for it today.
 */
export function priceHere(
  tier: SubscriptionTier,
  by: BillingInterval,
  { current, move }: Pick<PlanState, 'current' | 'move'>,
  held: Held
): ReturnType<typeof priceOf> | null {
  const list = priceOf(tier, by);
  if (move)
    return { ...list, sum: formatPriceSaid(move.amountCents), or: null };
  if (!current) return list;
  const { billingInterval, paysCents } = held;
  // What a year saves is worked out from the list, so it is true at that alone.
  const or =
    billingInterval !== null && paysCents === tierPrice(tier, billingInterval)
      ? list.or
      : null;
  if (billingInterval !== null && by !== billingInterval)
    return { ...list, or };
  return paysCents === null
    ? null
    : { ...list, sum: formatPriceSaid(paysCents), or };
}

/** "£15 a month, or £144 a year". */
export function bothPrices(tier: SubscriptionTier): string {
  const month = formatPriceSaid(tier.priceMonthly);
  return tier.priceAnnual > 0
    ? m.membership_offer_prices({
        month,
        year: formatPriceSaid(tier.priceAnnual),
      })
    : m.membership_offer_prices_month({ month });
}

/** Under the first words: the one plan with its prices, or how many there are. */
export function whatItIs(
  tiers: readonly SubscriptionTier[],
  org: string
): string[] {
  const [one, two] = tiers;
  if (!one) return [];
  if (!two)
    return [
      `${m.drawn_plans_what({ plan: one.name, org })}.`,
      `${bothPrices(one)}.`,
    ];
  return [
    m.drawn_plans_several({
      count: capital(numberWord(tiers.length)),
      price: formatPriceSaid(Math.min(...tiers.map((t) => t.priceMonthly))),
    }),
  ];
}

/** The portals that come with a plan, as they are listed. */
export const portalsWith = (
  portals: readonly JourneyCardView[],
  tierId: string
): JourneyCardView[] => portals.filter((portal) => isOn(portal, tierId));

/**
 * The portals that are sold by themselves, the least first. One that a plan
 * has as well is still sold.
 */
export const portalsSold = (
  portals: readonly JourneyCardView[]
): (JourneyCardView & { priceCents: number })[] =>
  portals
    .filter(
      (portal): portal is JourneyCardView & { priceCents: number } =>
        (portal.priceCents ?? 0) > 0
    )
    .sort((a, b) => a.priceCents - b.priceCents);

/** "£35", or "From £35" where they are not all one price. */
export function fromPrice(
  sold: readonly { priceCents: number }[]
): string | null {
  const [least] = sold;
  if (!least) return null;
  const price = formatPriceSaid(least.priceCents);
  return sold.every(({ priceCents }) => priceCents === least.priceCents)
    ? price
    : m.drawn_front_keep_from({ price });
}

/** What a plan gives, by `counted` ("six pieces and two portals"); without a number where that is not known. */
export const givesWords = (plan: string, counted: string): string =>
  counted
    ? m.drawn_plans_gives_counted({ held: capital(counted) })
    : m.drawn_plans_gives_all({ plan });

/** "Portal. Four practices, in three stages." */
export const portalWords = (
  portal: Pick<JourneyCardView, 'practiceCount' | 'stageCount'>
): string =>
  m
    .drawn_plans_portal({
      holds:
        portal.practiceCount > 0 && portal.stageCount > 0
          ? holdsWords(portal.practiceCount, portal.stageCount)
          : '',
    })
    .trim();

/**
 * "Twelve films and nine recordings are here so far, on breath and grief."
 * Null when it was not read, or there is too little to count.
 */
export function whatIsHere(
  stats: {
    content: { total: number; video: number; audio: number; written: number };
    categories: readonly { name: string }[];
  } | null
): string | null {
  if (!stats || !enoughToCount(stats.content.total)) return null;
  const { video, audio, written } = stats.content;
  const kinds = [
    ...(video > 0 ? [countOf('video', video)] : []),
    ...(audio > 0 ? [countOf('audio', audio)] : []),
    ...(written > 0 ? [countOf('written', written)] : []),
  ];
  if (kinds.length === 0) return null;
  const said = capital(andList(kinds));
  const topics = stats.categories.slice(0, 5).map(({ name }) => name);
  return topics.length > 1
    ? m.drawn_plans_there_is_topics({ kinds: said, topics: andList(topics) })
    : m.drawn_plans_there_is({ kinds: said });
}

/** Where a plan stands, in a few words over its price; null for one that is nothing to them. */
export function standsWords(
  { label, move }: Pick<PlanState, 'label' | 'move'>,
  periodEnd: string | null
): string | null {
  switch (label) {
    case 'moving': {
      if (!move) return null;
      const date = formatSentenceDate(move.effectiveAt);
      return move.kind === 'billing'
        ? m.pricing_billing_from_month({ date })
        : m.pricing_move_from({ date });
    }
    case 'cancelling':
      return periodEnd
        ? m.pricing_plan_ends_on({ date: formatDate(periodEnd) })
        : m.subscription_status_cancelling();
    case 'past_due':
      return m.pricing_payment_failed();
    case 'paused':
      return m.pricing_plan_paused();
    case 'active':
      return m.drawn_plans_is_yours();
    default:
      return null;
  }
}

/**
 * The words on a plan's button; or, where there is nothing to press, what is
 * said in its place (`said`). The same as the dialog it opens is called.
 */
export function actWords(
  { act }: Pick<PlanState, 'act'>,
  plan: string,
  by: BillingInterval,
  only: boolean,
  disputed = false
): { press: string } | { said: string } | null {
  // A payment for their plan is being looked into: no move is offered that
  // costs. The server would refuse it, and they are asked for nothing.
  if (disputed && (act.kind === 'switch' || act.kind === 'switch-interval')) {
    return { said: m.drawn_plans_disputed_short() };
  }
  switch (act.kind) {
    case 'subscribe':
      return {
        press: only ? m.membership_become() : m.drawn_plans_join({ plan }),
      };
    case 'reactivate':
      // The same name as on Your membership and For you: it is one thing.
      return { press: m.membership_keep() };
    case 'update-payment':
      return { press: m.pricing_update_payment() };
    case 'resume':
      return { press: m.pricing_resume_plan() };
    case 'switch-interval':
      return {
        press:
          by === 'year'
            ? m.pricing_change_title_billing_year()
            : m.pricing_change_title_billing_month(),
      };
    case 'switch':
      return {
        press:
          act.way === 'up'
            ? m.pricing_change_title_upgrade({ plan })
            : m.pricing_change_title_switch({ plan }),
      };
    case 'reactivate-first':
      return { said: m.drawn_plans_keep_first() };
    case 'blocked':
      return { said: m.drawn_plans_blocked() };
    // Its label says so already, and from when.
    case 'moving':
    case 'current':
      return null;
  }
}
