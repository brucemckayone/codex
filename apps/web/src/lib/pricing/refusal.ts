/**
 * What somebody is told when a plan is refused: to subscribe to it, or to
 * change to it. One set of words, for either look (Codex-2hxff.69).
 */
import { scheduledElsewhereLine } from '$lib/utils/scheduled-elsewhere';
import * as m from '$paraglide/messages';

/**
 * What a subscriber is told when Subscribe or Change plan is refused
 * (Codex-2hxff.69; owner decision 2026-10-26, "Plain message + right
 * action").
 */
export interface Refusal {
  message: string;
  /** A real failure, headed "Something went wrong"; a refusal is not. */
  failed: boolean;
  /** A retry can work: no answer, a server error or too many requests. */
  retryable: boolean;
  /** Already subscribed: the way to manage it. */
  manage: boolean;
  /**
   * The page is out of date (the plan has gone, or the subscription
   * changed elsewhere): it reads its plans and subscription again.
   */
  refreshPlans: boolean;
}

/** A refused command as the page reads it (`toCommandFailure`'s fields). */
export type CommandFailure = {
  code?: string;
  detailsCode?: string;
  /** The id support was alerted with (SUBSCRIPTION_SCHEDULED_ELSEWHERE). */
  errorId?: string;
  status?: number;
  message?: string;
};

/**
 * Keyed on `details.code` first: most subscription errors put their own
 * code there, under a class code (NOT_FOUND, CONFLICT,
 * BUSINESS_LOGIC_ERROR) at the top level. The worker's own message is
 * shown for one case only, PAYMENT_REQUIRED, whose text the subscription
 * service writes for subscribers. Every other one is written for
 * developers ("Stripe Price not configured for this tier and interval").
 */
export function describeRefusal(
  failure: CommandFailure,
  action: 'checkout' | 'change',
  /** The space's name, for the refusals that name it. */
  org: string
): Refusal {
  const status = failure.status ?? 500;
  const retryable =
    failure.code === undefined ||
    status >= 500 ||
    status === 408 ||
    status === 429;
  const refusal = {
    failed: false,
    retryable: false,
    manage: false,
    refreshPlans: false,
  };
  switch (failure.detailsCode ?? failure.code) {
    // A plan with an open chargeback is refused under a top-level
    // CONFLICT (Codex-2hxff.60). Retrying can't help.
    case 'SUBSCRIPTION_DISPUTED':
      return { ...refusal, message: m.subscription_tier_change_disputed() };
    case 'ALREADY_SUBSCRIBED':
      return {
        ...refusal,
        message: m.pricing_refusal_already_subscribed({ org }),
        manage: true,
      };
    case 'TIER_NOT_FOUND':
      return {
        ...refusal,
        message: m.pricing_refusal_plan_gone(),
        refreshPlans: true,
      };
    case 'CONNECT_ACCOUNT_NOT_READY':
    case 'CONNECT_ACCOUNT_NOT_FOUND':
      return {
        ...refusal,
        message: m.pricing_refusal_not_taking_subscriptions({
          org,
        }),
      };
    // Refused because the subscription is not what this page shows: set
    // to cancel (Q2), or with a move to a cheaper plan waiting that the
    // page doesn't know about (Codex-2hxff.16). A page that knows of the
    // move opens the dialog's own step instead (`stepForRefusal`). The
    // page reads the subscription again, so the cards and the notice
    // behind the dialog come right.
    case 'TIER_CHANGE_CANCELLING':
      return {
        ...refusal,
        message: m.pricing_refusal_change_cancelling(),
        refreshPlans: true,
      };
    case 'PENDING_MOVE_KEEP_FIRST':
      return {
        ...refusal,
        message: m.pricing_refusal_change_keep_first(),
        refreshPlans: true,
      };
    case 'TIER_CHANGE_INTERVAL_WHILE_MOVING':
      return {
        ...refusal,
        message: m.pricing_refusal_change_interval_while_moving(),
        refreshPlans: true,
      };
    // A Stripe schedule that isn't ours (Codex-2hxff.97): nothing was
    // written, support has been alerted, and a retry can't help.
    case 'SUBSCRIPTION_SCHEDULED_ELSEWHERE':
      return {
        ...refusal,
        message:
          scheduledElsewhereLine(failure) ??
          m.subscription_refusal_scheduled_elsewhere_no_ref(),
      };
    // Stripe declined the proration invoice during an upgrade. The price
    // update was reverted on Stripe's side — the user is still on their
    // existing tier, and a retry fails until the card is updated.
    case 'PAYMENT_REQUIRED':
      return {
        ...refusal,
        failed: true,
        message: failure.message || m.pricing_refusal_payment_declined(),
      };
    // "Please try again" only where Try again is offered.
    default:
      return {
        ...refusal,
        failed: true,
        retryable,
        message:
          action === 'checkout'
            ? retryable
              ? m.pricing_refusal_checkout_problem()
              : m.pricing_refusal_checkout_refused()
            : retryable
              ? m.subscription_checkout_error()
              : m.pricing_refusal_change_refused(),
      };
  }
}

/** A command's answer as its failure; one with no answer has no code. */
export const failureOf = (result: object): CommandFailure =>
  'code' in result ? (result as CommandFailure) : {};

/**
 * What they hold could not be read, so it is not known whether they are a
 * member already: Subscribe refuses, rather than sell a second one.
 */
export const standingUnknown = (): Refusal => ({
  message: m.pricing_refusal_subscription_unknown(),
  failed: true,
  retryable: false,
  manage: false,
  refreshPlans: false,
});
