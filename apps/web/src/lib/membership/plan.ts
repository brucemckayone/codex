/**
 * Your membership, inside the org (Codex-4mxee.10.7; home-you round U1,
 * kit/you.js `planCard`, `manage`): where the member's plan stands, and every
 * line the page says about it, in the mock's words.
 *
 * READ FROM. The awaited plan read: `GET /subscriptions/current` (the row,
 * its tier, a waiting move) and the org's plans (`GET .../tiers`). Nothing
 * here calls a server; the page and its tests hand it the answers.
 *
 * THE RULES IT SAYS (binding, tier-move.ts): a move INTO yearly starts a new
 * year today, charged now less what is left of the month; a move OUT of
 * yearly waits for the year's end, nothing credited; a cancelled membership
 * cannot change plan (Keep it first). A payment that is due still opens
 * everything while Stripe tries again (`past_due` grants access).
 */
import { subscriptionStatusGrantsAccess } from '@codex/constants';
import type { YearSaving } from '$lib/for-you/types';
import { yearSaving } from '$lib/for-you/yours';
import type {
  CurrentSubscription,
  PendingTierChange,
  SubscriptionTier,
} from '$lib/types';
import { formatPrice, formatSentenceDate } from '$lib/utils/format';
import {
  waitingMoveBody,
  waitingMoveKeepLabel,
  waitingMoveTitle,
} from '$lib/utils/plan-label';
import * as m from '$paraglide/messages';
import { andList } from './and-list';

export type Interval = 'month' | 'year';

/** Renews; cancelled and open until it ends; or a payment is due. */
export type Standing = 'renews' | 'ends' | 'due';

export interface MemberPlan {
  kind: 'member';
  standing: Standing;
  /**
   * A payment for it is in dispute. What it opens is closed until that is
   * settled, and the server refuses a change of plan; it can still be stopped.
   */
  disputed: boolean;
  tierId: string;
  tierName: string;
  interval: Interval;
  /** What each period bills now. */
  priceCents: number;
  monthlyCents: number;
  yearlyCents: number;
  /** ISO: the end of the paid period (it renews, or ends, then). */
  periodEnd: string | null;
  /** A move to monthly billing waiting for the year's end. */
  toMonthly: { amountCents: number; effectiveAt: string } | null;
  /** A move to another plan waiting for the renewal. */
  toPlan: PendingTierChange | null;
  /** Monthly, with a yearly price that saves: the year's saving. */
  saving: YearSaving | null;
}

export interface NoPlan {
  kind: 'none';
  /** The cheapest plan on sale, or null when there is none. */
  offer: { monthlyCents: number; saving: YearSaving | null } | null;
}

export type MembershipPlan = MemberPlan | NoPlan;

/** The awaited read the page is drawn from. */
export interface MembershipPlanRead {
  current: CurrentSubscription | null;
  tiers: SubscriptionTier[];
}

function standingOf(current: CurrentSubscription): Standing {
  if (current.status === 'past_due') return 'due';
  if (current.cancelAtPeriodEnd || current.status === 'cancelling') {
    return 'ends';
  }
  return 'renews';
}

/**
 * What each period bills them now. While a cheaper plan waits for the renewal,
 * the row's `amountCents` is that next bill and `heldAmountCents` what they pay
 * now; a waiting change of billing keeps the yearly price in `amountCents`.
 */
export function paysNow({
  amountCents,
  heldAmountCents,
  pendingTierChange: waiting,
}: Pick<CurrentSubscription, 'amountCents' | 'pendingTierChange'> &
  Partial<Pick<CurrentSubscription, 'heldAmountCents'>>): number {
  return waiting && waiting.kind !== 'billing'
    ? (heldAmountCents ?? amountCents)
    : amountCents;
}

/**
 * The plan as the page draws it. Only a membership that opens the library is
 * a member's plan (active, cancelling, past due); anything else (ended,
 * paused, incomplete) is offered the membership, as For you does.
 */
export function planOf(read: MembershipPlanRead): MembershipPlan {
  const { current, tiers } = read;
  if (current?.tier && subscriptionStatusGrantsAccess(current.status)) {
    const interval: Interval =
      current.billingInterval === 'year' ? 'year' : 'month';
    const waiting = current.pendingTierChange;
    return {
      kind: 'member',
      standing: standingOf(current),
      disputed: !!current.disputedAt,
      tierId: current.tier.id,
      tierName: current.tier.name,
      interval,
      priceCents: paysNow(current),
      monthlyCents: current.tier.priceMonthly,
      yearlyCents: current.tier.priceAnnual,
      periodEnd: current.currentPeriodEnd ?? null,
      toMonthly:
        waiting?.kind === 'billing' && waiting.billingInterval === 'month'
          ? {
              amountCents: waiting.amountCents,
              effectiveAt: waiting.effectiveAt,
            }
          : null,
      toPlan: waiting && waiting.kind !== 'billing' ? waiting : null,
      saving:
        interval === 'month'
          ? yearSaving(current.tier.priceMonthly, current.tier.priceAnnual)
          : null,
    };
  }
  const cheapest = [...tiers].sort(
    (a, b) => a.priceMonthly - b.priceMonthly
  )[0];
  return {
    kind: 'none',
    offer: cheapest
      ? {
          monthlyCents: cheapest.priceMonthly,
          saving: yearSaving(cheapest.priceMonthly, cheapest.priceAnnual),
        }
      : null,
  };
}

const dateOf = (iso: string | null): string =>
  iso ? formatSentenceDate(iso) : '';

/**
 * How a price is said. Today's page always shows pence ("£15.00"); the drawn
 * look says a whole price whole (`formatPriceSaid`), in these same sentences.
 */
export type SayPrice = (cents: number) => string;

/** "£4.99 a month", "£50.30 a year": plans always show pence. */
export function priceWords(
  cents: number,
  interval: Interval,
  say: SayPrice = formatPrice
): string {
  const price = say(cents);
  return interval === 'year'
    ? m.membership_price_year({ price })
    : m.membership_price_month({ price });
}

/** The page's first line, under its title. */
export function headLine(plan: MembershipPlan, boughtHere: boolean): string {
  if (plan.kind === 'none') {
    return boughtHere ? m.membership_line_pieces() : m.membership_line_none();
  }
  const tier = plan.tierName;
  const price = priceWords(plan.priceCents, plan.interval);
  if (plan.disputed) return m.membership_line_disputed({ tier, price });
  if (plan.standing === 'ends') {
    return m.membership_line_ends({ tier, date: dateOf(plan.periodEnd) });
  }
  if (plan.standing === 'due') return m.membership_line_due({ tier, price });
  if (plan.toPlan) {
    const move = waitingMoveTitle(plan.toPlan, formatSentenceDate);
    return m.membership_line_moves({ tier, price, move });
  }
  return m.membership_line_renews({
    tier,
    price,
    date: dateOf(plan.periodEnd),
  });
}

/**
 * What a plan says while a payment for it is looked into, a membership's and a
 * portal's alike. `endsAt`: it is also set to end, and then it says when.
 */
export function heldLine(endsAt: string | null): string {
  const held = m.membership_status_disputed();
  return endsAt
    ? `${held} ${m.membership_cancel_tick_ends({ date: dateOf(endsAt) })}`
    : held;
}

/**
 * The plan card's status line. A payment due names Stripe's next try when
 * the card read has it (`nextAttempt`), and says "soon" until then.
 */
export function statusLine(
  plan: MemberPlan,
  retryAt: string | null,
  say: SayPrice = formatPrice
): string {
  if (plan.disputed) {
    return heldLine(plan.standing === 'ends' ? plan.periodEnd : null);
  }
  if (plan.standing === 'ends') {
    return m.membership_status_ends({ date: dateOf(plan.periodEnd) });
  }
  if (plan.standing === 'due') {
    return retryAt
      ? m.membership_status_due({ date: dateOf(retryAt) })
      : m.membership_status_due_soon();
  }
  if (plan.toPlan) {
    return `${waitingMoveTitle(plan.toPlan, formatSentenceDate)}. ${waitingMoveBody(plan.toPlan, plan.tierName, formatSentenceDate, say)}`;
  }
  if (plan.toMonthly) {
    return m.membership_status_to_monthly({
      date: dateOf(plan.toMonthly.effectiveAt),
      price: say(plan.toMonthly.amountCents),
    });
  }
  return m.membership_status_renews({ date: dateOf(plan.periodEnd) });
}

export type FootAction = 'year' | 'stay' | 'keep';

/**
 * The plan card's foot: the year's saving with Switch to yearly; the way to
 * stay (`stayWords`) while a move waits; Keep my membership while it ends.
 * Nothing while a payment is due (no Switch to yearly then, U2) or in dispute.
 */
export function footOf(
  plan: MemberPlan,
  say: SayPrice = formatPrice
): { text: string; action: FootAction } | null {
  if (plan.disputed || plan.standing === 'due') return null;
  if (plan.standing === 'ends') {
    return {
      text: m.membership_foot_keep({
        price: priceWords(plan.priceCents, plan.interval, say),
        date: dateOf(plan.periodEnd),
      }),
      action: 'keep',
    };
  }
  if (plan.toPlan) {
    return { text: m.membership_foot_call_off(), action: 'stay' };
  }
  if (plan.toMonthly) {
    return { text: m.membership_foot_waits(), action: 'stay' };
  }
  if (plan.interval === 'month' && plan.saving) {
    return {
      text: m.membership_foot_saving({
        year: say(plan.saving.yearCents),
        percent: String(plan.saving.percent),
      }),
      action: 'year',
    };
  }
  return null;
}

/** What calls a waiting move off: the plan they are on, or its year. */
export const stayWords = ({ toPlan }: Pick<MemberPlan, 'toPlan'>): string =>
  toPlan ? waitingMoveKeepLabel(toPlan) : m.membership_stay_yearly();

/** The Change plan row's line. */
export function changeRowLine(plan: MemberPlan): string {
  if (plan.interval === 'year') return m.membership_change_year();
  return plan.saving
    ? m.membership_change_month({ percent: String(plan.saving.percent) })
    : m.membership_change_month_plain();
}

/**
 * The Cancel row's line, or null when it is not offered: a membership already
 * ending says so on its plan (Keep, once). One with a payment due ends at
 * once: the period it is in was never paid for (the server's `endNow`).
 */
export function cancelRowLine(plan: MemberPlan): string | null {
  if (plan.standing === 'ends') return null;
  if (plan.standing === 'due') return m.membership_cancel_row_line_due();
  const date = dateOf(plan.periodEnd);
  return plan.disputed
    ? m.membership_cancel_ends({ date })
    : m.membership_cancel_row_line({ date });
}

/** One plan the member can move to: a tier on one billing. */
export interface PlanOption {
  /** `tierId:interval`: the option's key. */
  id: string;
  tierId: string;
  tierName: string;
  interval: Interval;
  name: string;
  cost: string;
  /** The plan they are on now. */
  mine: boolean;
}

/** What a plan option is read from: a tier's name, prices and order. */
export type TierPrices = Pick<
  SubscriptionTier,
  'id' | 'name' | 'priceMonthly' | 'priceAnnual' | 'sortOrder'
>;

/** Every plan the org sells, each tier on both billings, in the tiers' order. */
export function optionsOf(
  plan: MemberPlan,
  tiers: readonly TierPrices[],
  say: SayPrice = formatPrice
): PlanOption[] {
  // The member's own tier is always listed, even off sale since they joined.
  const own: TierPrices = {
    id: plan.tierId,
    name: plan.tierName,
    priceMonthly: plan.monthlyCents,
    priceAnnual: plan.yearlyCents,
    sortOrder: -1,
  };
  const list: TierPrices[] = tiers.some((tier) => tier.id === plan.tierId)
    ? [...tiers]
    : [own, ...tiers];
  return list
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .flatMap((tier) => {
      const saving = yearSaving(tier.priceMonthly, tier.priceAnnual);
      const one = (interval: Interval): PlanOption => ({
        id: `${tier.id}:${interval}`,
        tierId: tier.id,
        tierName: tier.name,
        interval,
        name:
          interval === 'year'
            ? m.membership_opt_year({ tier: tier.name })
            : m.membership_opt_month({ tier: tier.name }),
        cost:
          interval === 'year' && saving
            ? m.membership_opt_year_saving({
                price: say(tier.priceAnnual),
                percent: String(saving.percent),
              })
            : priceWords(
                interval === 'year' ? tier.priceAnnual : tier.priceMonthly,
                interval,
                say
              ),
        mine: tier.id === plan.tierId && interval === plan.interval,
      });
      return [one('month'), one('year')];
    });
}

/** What cancelling means, said before it is done. */
export function cancelTicks(
  plan: MemberPlan,
  boughtTitles: readonly string[]
): string[] {
  const date = dateOf(plan.periodEnd);
  return [
    ...(plan.standing === 'due'
      ? [m.membership_cancel_tick_due(), m.membership_cancel_tick_close_now()]
      : [
          plan.disputed
            ? m.membership_cancel_tick_ends({ date })
            : m.membership_cancel_tick_open({ date }),
          m.membership_cancel_tick_close(),
        ]),
    ...(boughtTitles.length > 0
      ? [m.membership_cancel_tick_bought({ titles: andList(boughtTitles) })]
      : []),
    m.membership_cancel_tick_place(),
  ];
}

/** The button that cancels: with the day it ends, or that it ends now. */
export function cancelGo(
  plan: Pick<MemberPlan, 'standing' | 'periodEnd'>
): string {
  if (plan.standing === 'due') return m.membership_cancel_now();
  const date = dateOf(plan.periodEnd);
  return date ? m.membership_cancel_on({ date }) : m.drawn_mb_stop_go();
}

/** The preview a move is confirmed against (the membership's or a course plan's). */
export interface MovePreview {
  amountDueCents: number;
  newRecurringAmountCents: number;
  newRecurringInterval: Interval;
  prorationDate: number;
  takesEffect: 'now' | 'period_end';
}

/**
 * The confirm's words and its button, from the preview's own figures: what
 * is charged today and what each period bills after.
 */
export function confirmWords(
  option: Pick<PlanOption, 'tierId' | 'name' | 'interval'>,
  preview: MovePreview,
  plan: Pick<MemberPlan, 'tierId' | 'periodEnd'>,
  say: SayPrice = formatPrice
): { say: string; button: string } {
  const due = say(preview.amountDueCents);
  const then = priceWords(
    preview.newRecurringAmountCents,
    preview.newRecurringInterval,
    say
  );
  const sameTier = option.tierId === plan.tierId;
  if (preview.takesEffect === 'now') {
    if (sameTier && option.interval === 'year') {
      return {
        say: m.membership_confirm_year({
          due,
          year: say(preview.newRecurringAmountCents),
          date: formatSentenceDate(new Date(preview.prorationDate * 1000)),
        }),
        button: m.membership_pay_and_move({ due }),
      };
    }
    return {
      say: m.membership_confirm_now({ plan: option.name, due, price: then }),
      button: m.membership_pay_and_change({ due }),
    };
  }
  const date = dateOf(plan.periodEnd);
  if (sameTier && option.interval === 'month') {
    return {
      say: m.membership_confirm_wait_month({
        date,
        price: say(preview.newRecurringAmountCents),
      }),
      button: m.membership_move_monthly(),
    };
  }
  return {
    say: m.membership_confirm_wait({ plan: option.name, date, price: then }),
    button: m.membership_move_to({ plan: option.name }),
  };
}

/** The toast once a move is made. Money moved now: no Undo, the receipt is the record. */
export function movedToast(
  option: Pick<PlanOption, 'tierId' | 'name' | 'interval'>,
  preview: MovePreview,
  plan: Pick<MemberPlan, 'tierId' | 'periodEnd'>,
  say: SayPrice = formatPrice
): string {
  const due = say(preview.amountDueCents);
  const sameTier = option.tierId === plan.tierId;
  if (preview.takesEffect === 'now') {
    return sameTier && option.interval === 'year'
      ? m.membership_done_yearly({ due })
      : m.membership_done_now({ plan: option.name, due });
  }
  const date = dateOf(plan.periodEnd);
  return sameTier && option.interval === 'month'
    ? m.membership_done_monthly({ date })
    : m.membership_done_wait({ plan: option.name, date });
}
