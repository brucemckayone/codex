/**
 * Your portal plans (Codex-4mxee.10.7; home-you round U2, kit/you2.js): a
 * portal's own plan on Your membership, drawn as the membership's card in the
 * portal's own look (`pp=panels`, picked), with its price, its renewal, and
 * Change and Cancel.
 *
 * READ FROM, all once per page and never per row:
 *   - the plans: `GET /subscriptions/courses/mine?organizationId=` (each a
 *     `UserCourseSubscription`);
 *   - their look and size: the Portals page's own read of the org's portals,
 *     joined on `courseId`;
 *   - the card each pays with, and Stripe's next try: the payment-method read.
 *
 * "ONLY WHEN THE PORTAL SELLS BOTH" (owner, U2). The plan read says it:
 * `sellsBoth`, by the same rule the change of billing refuses by
 * (`bothBillingsOnSale` in @codex/subscription). A price withdrawn between
 * the read and the press still answers COURSE_PLAN_BILLING_NOT_SOLD, which
 * takes Change away for that plan (`notSold`).
 */
import type {
  CoursePlanBillingPreview,
  JourneyCardView,
  PlanPaymentMethod,
} from '@codex/shared-types';
import type { UserCourseSubscription } from '$lib/types';
import { formatPrice, formatSentenceDate } from '$lib/utils/format';
import { spelled } from '$lib/you/place';
import * as m from '$paraglide/messages';
import {
  heldLine,
  type Interval,
  type PlanOption,
  priceWords,
  type SayPrice,
} from './plan';
import type { CommandAnswer } from './plan-change.svelte';
import type { NotDone } from './unconfirmed';

/** What a plan offers to be pressed, by its state. */
export type PlanActs =
  /** Cancelled and still open, and still sold: Keep it. */
  | { kind: 'keep' }
  /** Cancelled, and no longer sold or in dispute: nothing to press. */
  | { kind: 'ending' }
  /** A payment is due: Change card, or Cancel, which ends it at once. */
  | { kind: 'card' }
  /** A move to monthly waits for the year's end: Stay yearly. */
  | { kind: 'stay' }
  /** Change (when it sells both, and nothing refuses a change) and Cancel. */
  | { kind: 'manage'; change: boolean };

/** Set to end: cancelled, or no longer offered. */
const endingOf = (plan: UserCourseSubscription): boolean =>
  plan.cancelAtPeriodEnd || plan.status === 'cancelling';

export function actsOf(
  plan: UserCourseSubscription,
  notSold: boolean
): PlanActs {
  // In dispute it can be stopped and nothing else, as the membership is and as
  // the account page has it: no card to change, no move, nothing to take back.
  if (plan.disputedAt !== null) {
    return endingOf(plan)
      ? { kind: 'ending' }
      : { kind: 'manage', change: false };
  }
  if (endingOf(plan)) {
    return plan.canReactivate ? { kind: 'keep' } : { kind: 'ending' };
  }
  if (plan.status === 'past_due') return { kind: 'card' };
  if (plan.waitingBilling?.interval === 'month') return { kind: 'stay' };
  // Billing that is paused refuses any change (refuseOnRow).
  const paused = plan.status === 'paused';
  return { kind: 'manage', change: plan.sellsBoth && !notSold && !paused };
}

export type PlanState = 'active' | 'ends' | 'failed' | 'disputed';

/**
 * A plan's state, for `data-state` and the words. A dispute comes first: what
 * the plan opens is closed until it is settled, whatever else is true of it.
 */
export function stateOf(plan: UserCourseSubscription): PlanState {
  if (plan.disputedAt !== null) return 'disputed';
  if (endingOf(plan)) return 'ends';
  if (plan.status === 'past_due') return 'failed';
  return 'active';
}

/** Where a plan stands, in words. */
function statusOf(
  plan: UserCourseSubscription,
  retryAt: string | null,
  say: SayPrice
): string {
  switch (stateOf(plan)) {
    case 'disputed':
      return heldLine(endingOf(plan) ? plan.currentPeriodEnd : null);
    case 'ends': {
      const date = dateOf(plan.currentPeriodEnd);
      // It ends because it is no longer offered, and not because they said so.
      return plan.course.offSale
        ? m.membership_pp_ends_off_sale({ date })
        : m.membership_pp_ends({ date });
    }
    case 'failed':
      return retryAt
        ? m.membership_status_due({ date: dateOf(retryAt) })
        : m.membership_status_due_soon();
    case 'active':
      return plan.waitingBilling?.interval === 'month'
        ? m.membership_pp_to_monthly({
            date: dateOf(plan.waitingBilling.effectiveAt),
            price: say(plan.waitingBilling.amountCents),
          })
        : m.membership_status_renews({ date: dateOf(plan.currentPeriodEnd) });
  }
}

/** What cancelling a portal's plan means, said before it is done. */
export function planCancelTicks(
  plan: UserCourseSubscription,
  member: boolean
): string[] {
  return [
    ...endingTicks(plan),
    ...(member ? [m.membership_pp_tick_member()] : []),
  ];
}

function endingTicks(plan: UserCourseSubscription): string[] {
  const date = dateOf(plan.currentPeriodEnd);
  if (plan.status === 'past_due') {
    return [m.membership_cancel_tick_due(), m.membership_pp_tick_close_now()];
  }
  // Paused it is closed already, and its paid time ended when it was paused.
  if (plan.status === 'paused') {
    return [m.membership_cancel_tick_now(), m.membership_cancel_tick_place()];
  }
  return [
    // In dispute it is closed already: it only ends.
    plan.disputedAt !== null
      ? m.membership_cancel_tick_ends({ date })
      : m.membership_pp_tick_open({ date }),
    m.membership_pp_tick_close(),
  ];
}

/**
 * Cancelling it ends it at once: the period it is in was never paid for, or
 * ended when it was paused (the server's `endNow`).
 */
export const endsAtOnce = ({
  status,
}: Pick<UserCourseSubscription, 'status'>): boolean =>
  status === 'past_due' || status === 'paused';

/** The button that cancels: with the day it ends, or that it ends now. */
export function planCancelGo(plan: UserCourseSubscription): string {
  return endsAtOnce(plan)
    ? m.membership_cancel_now()
    : m.membership_cancel_on({ date: dateOf(plan.currentPeriodEnd) });
}

export interface PlanView {
  id: string;
  name: string;
  /** "£8.00 a month"; empty until the server knows what it bills. */
  price: string;
  status: string;
  /** What it opens; empty while a dispute keeps it closed. */
  opens: string;
  state: PlanState;
  cover: string | null;
  world: JourneyCardView['world'] | null;
}

const dateOf = (iso: string) => formatSentenceDate(iso);

/**
 * A plan as the page draws it. `look`: its portal on the Portals read (null
 * when not found there: H's deep ground, the name on it). `retryAt`: Stripe's
 * next try of a payment due, from the card read.
 */
export function planView(
  plan: UserCourseSubscription,
  look: Pick<
    JourneyCardView,
    'coverImageUrl' | 'world' | 'stageCount' | 'practiceCount'
  > | null,
  retryAt: string | null,
  say: SayPrice = formatPrice
): PlanView {
  const state = stateOf(plan);
  return {
    id: plan.id,
    name: plan.course.title,
    price:
      plan.amountCents === null
        ? ''
        : priceWords(plan.amountCents, plan.billingInterval, say),
    status: statusOf(plan, retryAt, say),
    opens:
      state === 'disputed'
        ? ''
        : look && look.stageCount > 0
          ? m.membership_pp_opens({
              stages: spelled(look.stageCount),
              practices: String(look.practiceCount),
            })
          : m.membership_pp_opens_plain(),
    state,
    cover: look?.coverImageUrl ?? null,
    world: look?.world ?? null,
  };
}

/** The two billings a portal plan can move between, its own marked. */
export function billingOptions(
  plan: UserCourseSubscription
): Array<Pick<PlanOption, 'id' | 'interval' | 'name' | 'mine'>> {
  return (['month', 'year'] as const).map((interval) => ({
    id: `${plan.id}:${interval}`,
    interval,
    name:
      interval === 'year'
        ? m.membership_pp_yearly()
        : m.membership_pp_monthly(),
    mine: plan.billingInterval === interval,
  }));
}

/**
 * The change's input: the preview's `prorationDate`, `quote` and
 * `newRecurringAmountCents`, passed back exactly as they came.
 */
export function coursePlanChangeInput(
  plan: Pick<UserCourseSubscription, 'id'>,
  organizationId: string,
  billingInterval: Interval,
  preview: Pick<
    CoursePlanBillingPreview,
    'prorationDate' | 'quote' | 'newRecurringAmountCents'
  >
) {
  return {
    courseSubscriptionId: plan.id,
    organizationId,
    billingInterval,
    prorationDate: preview.prorationDate,
    newRecurringAmountCents: preview.newRecurringAmountCents,
    ...(preview.quote ? { quote: preview.quote } : {}),
  };
}

/** The membership's change input, the same way (the pricing page's). */
export function membershipChangeInput(
  organizationId: string,
  option: Pick<PlanOption, 'tierId' | 'interval'>,
  preview: {
    prorationDate: number;
    quote?: string;
    newRecurringAmountCents: number;
  }
) {
  return {
    organizationId,
    newTierId: option.tierId,
    billingInterval: option.interval,
    prorationDate: preview.prorationDate,
    newRecurringAmountCents: preview.newRecurringAmountCents,
    ...(preview.quote ? { quote: preview.quote } : {}),
  };
}

/**
 * Stay yearly: call a waiting move to monthly off (nothing is charged). A
 * refusal changes nothing; the page says so and keeps the plan as it was. What
 * was not answered may have been called off: `unconfirmed` tells them apart.
 */
export async function stayYearly(
  plan: Pick<UserCourseSubscription, 'id'>,
  organizationId: string,
  keep: (input: {
    courseSubscriptionId: string;
    organizationId: string;
  }) => Promise<CommandAnswer<UserCourseSubscription>>
): Promise<
  { ok: true; plan: UserCourseSubscription } | ({ ok: false } & NotDone)
> {
  try {
    const answer = await keep({
      courseSubscriptionId: plan.id,
      organizationId,
    });
    return answer.success === true
      ? { ok: true, plan: answer.data }
      : { ok: false, code: answer.code, status: answer.status };
  } catch {
    return { ok: false };
  }
}

/** Stripe's next try of a plan's payment, from the card read; null when none is known. */
export function retryOf(
  cards: readonly PlanPaymentMethod[] | null,
  kind: PlanPaymentMethod['kind'],
  id: string
): string | null {
  return (
    cards?.find((card) => card.kind === kind && card.id === id)?.nextAttempt ??
    null
  );
}
