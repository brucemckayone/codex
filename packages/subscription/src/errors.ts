/**
 * Subscription Service Errors
 *
 * Domain-specific error classes for subscription, tier, and Connect operations.
 * Extends base errors from @codex/service-errors.
 */

import { ERROR_CODES } from '@codex/constants';
import {
  BusinessLogicError,
  ConflictError,
  InternalServiceError,
  NotFoundError,
  ServiceError,
  ValidationError,
} from '@codex/service-errors';

// Re-export base error classes for convenience
export {
  BusinessLogicError,
  ConflictError,
  ForbiddenError,
  InternalServiceError,
  isServiceError as isSubscriptionServiceError,
  NotFoundError,
  ServiceError as SubscriptionServiceError,
  ValidationError,
  wrapError,
} from '@codex/service-errors';

// ============================================================================
// Tier Errors
// ============================================================================

export class TierNotFoundError extends NotFoundError {
  constructor(tierId: string, context?: Record<string, unknown>) {
    super('Subscription tier not found', {
      tierId,
      code: 'TIER_NOT_FOUND',
      ...context,
    });
  }
}

/**
 * A tier someone is on, or is waiting to move to at their renewal
 * (Codex-2hxff.16, decision T5), cannot be deleted. Counts only: the context
 * is sent to the client.
 */
export class TierHasSubscribersError extends BusinessLogicError {
  constructor(tierId: string, subscriberCount: number, movingInCount = 0) {
    super('Cannot delete tier with active subscribers', {
      tierId,
      subscriberCount,
      movingInCount,
      code: 'TIER_HAS_SUBSCRIBERS',
    });
  }
}

/**
 * Deleting a tier that some films or courses are ONLY in, without saying what
 * happens to them (Codex-2hxff.91). The studio dialog asks "Move them to other
 * tiers" or "Keep them subscribers-only"; an older client that sends neither
 * fails safe here instead of leaving them in no tier by accident. Counts only:
 * the context is sent to the client.
 */
export class TierHasOnlyItemsError extends ConflictError {
  constructor(
    tierId: string,
    counts: { filmCount: number; courseCount: number }
  ) {
    super('Choose what happens to the items only in this plan', {
      tierId,
      filmCount: counts.filmCount,
      courseCount: counts.courseCount,
      code: 'TIER_HAS_ONLY_ITEMS',
    });
  }
}

export class TierSortOrderConflictError extends ConflictError {
  constructor(orgId: string, sortOrder: number) {
    super('A tier with this sort order already exists', {
      orgId,
      sortOrder,
      code: 'TIER_SORT_ORDER_CONFLICT',
    });
  }
}

/**
 * A yearly price below the monthly one, refused on save (owner decision
 * 2026-11-03, "Refuse yearly below monthly"; review C1 cycle 2, L3). A
 * monthly member who switched to such a year would be credited more unused
 * time than the year costs, and that credit sits on their one Stripe
 * customer, which pays their next bill anywhere. Tiers and course plans.
 */
export class YearlyPriceBelowMonthlyError extends ValidationError {
  constructor(prices: { priceMonthly: number; priceAnnual: number }) {
    super("The yearly price can't be less than the monthly price.", {
      code: 'YEARLY_PRICE_BELOW_MONTHLY',
      ...prices,
    });
  }
}

/** Refuse a yearly price below the monthly one, before anything is written. */
export function assertYearlyNotBelowMonthly(prices: {
  priceMonthly: number;
  priceAnnual: number;
}): void {
  if (prices.priceAnnual < prices.priceMonthly) {
    throw new YearlyPriceBelowMonthlyError(prices);
  }
}

// ============================================================================
// Subscription Errors
// ============================================================================

export class SubscriptionNotFoundError extends NotFoundError {
  constructor(context?: Record<string, unknown>) {
    super('Subscription not found', {
      code: 'SUBSCRIPTION_NOT_FOUND',
      ...context,
    });
  }
}

export class AlreadySubscribedError extends ConflictError {
  constructor(userId: string, orgId: string) {
    super('User already has an active subscription to this organization', {
      userId,
      orgId,
      code: 'ALREADY_SUBSCRIBED',
    });
  }
}

export class SubscriptionCheckoutError extends BusinessLogicError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, {
      code: 'SUBSCRIPTION_CHECKOUT_ERROR',
      ...context,
    });
  }
}

/**
 * Stripe rejected the proration invoice payment during a tier upgrade.
 *
 * Maps to HTTP 402 (Payment Required). Stripe's `payment_behavior:
 * 'error_if_incomplete'` reverts the price update on failure, so the
 * subscription stays on the old tier — no reconciliation needed. The
 * frontend surfaces this as a "card declined, please update your payment
 * method" toast.
 *
 * `context.prorationDate` is the Unix-seconds timestamp that
 * `SubscriptionService.changeTier` forwarded to Stripe as `proration_date`.
 * The pricing dialog uses its presence/identity to branch:
 *   - if the dialog still holds the same prorationDate, the failure is
 *     payment-side (declined card / SCA needed) — prompt for a fresh
 *     payment method, keep the preview;
 *   - if the dialog has no matching prorationDate (e.g. preview never
 *     ran, or the user reloaded), refresh `previewTierChange` before
 *     retrying.
 *
 * `context.tierIdAtCommit` is the new tier id the failed commit targeted
 * — exposed so the dialog can correlate the error to the specific row
 * the user clicked (defensive: the dialog could in principle be open on
 * a different tier by the time the error returns).
 *
 * The context is sent to the client verbatim as `details`, so it never carries
 * Stripe's raw message (Codex-2hxff.23, SEC-02). The thrower logs that through
 * obs with an errorId instead.
 */
export interface SubscriptionPaymentRequiredErrorContext
  extends Record<string, unknown> {
  userId: string;
  organizationId: string;
  newTierId: string;
  billingInterval: 'month' | 'year';
  /** Matches the log line that holds Stripe's own message. */
  errorId?: string;
  /** Banned: the index signature would otherwise accept it again. */
  stripeMessage?: never;
  prorationDate?: number;
  tierIdAtCommit?: string;
}

export class SubscriptionPaymentRequiredError extends ServiceError {
  constructor(
    message: string,
    context?: SubscriptionPaymentRequiredErrorContext
  ) {
    super(message, 'PAYMENT_REQUIRED', 402, context);
  }
}

/**
 * A tier change confirmed with a preview's `prorationDate` the server no
 * longer honours (Codex-2hxff.15, SUB-12; owner decision 2026-10-22): older
 * than `TIER_CHANGE_PREVIEW_TTL_MS`, in the future, or before the current
 * billing period. Nothing was changed at Stripe.
 *
 * Maps to HTTP 409 with its own top-level code, as
 * `SubscriptionPaymentRequiredError` does, so the pricing dialog can tell it
 * apart: it shows "Prices changed, review again" and fetches a fresh preview
 * for the subscriber to confirm.
 */
export class TierChangePreviewExpiredError extends ServiceError {
  constructor(context: { prorationDate: number; newTierId: string }) {
    super(
      'Prices changed. Review the change again.',
      'TIER_CHANGE_PREVIEW_EXPIRED',
      409,
      context
    );
  }
}

// ============================================================================
// Tier change refusals (Codex-2hxff.16, owner decisions T1-T4, Q1-Q4)
// ============================================================================
//
// Each is refused before Stripe is written to, with its own code in the
// context (sent to the client as `details`, as SUBSCRIPTION_DISPUTED is), so
// the pricing dialog can say why. Ids only.

/**
 * A change of plan while the subscription is set to cancel (Q2): the member
 * reactivates first. Picking a plan never reactivates it.
 */
export class TierChangeCancellingError extends ConflictError {
  constructor(organizationId: string) {
    super('Reactivate your subscription to change plan.', {
      code: 'TIER_CHANGE_CANCELLING',
      organizationId,
    });
  }
}

/**
 * A change that starts now and moves money, while a move to a cheaper plan
 * waits (T2). The item already carries the cheaper Price, so Stripe would
 * credit the unused time at the cheaper rate and over-charge: the client keeps
 * the current plan first (`POST /subscriptions/keep-current-plan`), then
 * previews the change again. The same while a change of billing waits for
 * the year's end (Codex-2hxff.97): a dearer plan, or the current one on its
 * current billing, is Keep first.
 */
export class PendingMoveKeepFirstError extends ConflictError {
  constructor(organizationId: string, newTierId: string) {
    super(
      'A change to your plan is already set for your renewal. Keep your current plan first, then change.',
      { code: 'PENDING_MOVE_KEEP_FIRST', organizationId, newTierId }
    );
  }
}

/**
 * A switch INTO yearly billing while a move to a cheaper plan waits (Q3,
 * narrowed by Q2 of Codex-2hxff.97): the switch starts a new period today
 * and the move waits for the renewal, so both cannot hold. A switch to
 * monthly billing waits for the year's end, so it joins the move instead.
 */
export class TierChangeIntervalWhileMovingError extends ConflictError {
  constructor(organizationId: string) {
    super(
      'Your move to a cheaper plan is still set. Change how often you are billed once it has started, or keep your current plan first.',
      { code: 'TIER_CHANGE_INTERVAL_WHILE_MOVING', organizationId }
    );
  }
}

/**
 * A cheaper plan on yearly billing, from monthly (T1, Q1): plan first, then
 * billing. `firstStep` is the change the dialog offers instead: the target
 * plan on the member's current billing period. From yearly, a cheaper plan on
 * monthly billing is one waiting change instead (Codex-2hxff.97, Q3).
 */
export class TierChangeTwoStepsError extends BusinessLogicError {
  constructor(
    organizationId: string,
    firstStep: { tierId: string; billingInterval: 'month' | 'year' }
  ) {
    super(
      'Moving to a cheaper plan on another billing period takes two steps: the plan first, then the billing.',
      { code: 'TIER_CHANGE_TWO_STEPS', organizationId, firstStep }
    );
  }
}

/**
 * The Stripe subscription carries a subscription schedule that is not ours
 * (Codex-2hxff.97, data design §3.4): one made in the Stripe Dashboard, for
 * example. Our only schedules carry a change of billing period waiting for
 * the year's end, and a write through someone else's schedule would change
 * or split it. Nothing is written; support is alerted with the same
 * `errorId`, which the client shows beside its fixed words.
 */
export class SubscriptionScheduledElsewhereError extends ConflictError {
  constructor(organizationId: string, errorId: string) {
    super(
      "This subscription can't be changed here just now. Please contact support.",
      { code: 'SUBSCRIPTION_SCHEDULED_ELSEWHERE', organizationId, errorId }
    );
  }
}

/**
 * Keep current plan after the renewal the move lands on (§4): the cheaper
 * bill has been raised, so the held Price is never put back. The page reads
 * the subscription again.
 */
export class MoveAlreadyLandedError extends ConflictError {
  constructor(organizationId: string) {
    super('Your plan has already changed at your renewal.', {
      code: 'MOVE_ALREADY_LANDED',
      organizationId,
    });
  }
}

// ============================================================================
// Course Subscription Errors (Codex-2pryk WP-6 · SPEC §7)
// ============================================================================

/**
 * What was typed isn't the space's name (400). The code is the ownership
 * transfer's, which asks for the name the same way.
 */
export class SpaceNameMismatchError extends ServiceError {
  constructor() {
    super(
      "The name you typed isn't the name of this space.",
      'CONFIRM_NAME_MISMATCH',
      400,
      { field: 'name' }
    );
  }
}

/**
 * Reactivating a course subscription whose course is no longer offered
 * (Codex-2hxff.52): the off-sale sweep cancelled it, and reactivating would
 * undo that. A plan that was only switched off (course still on sale) may be
 * reactivated (owner Q6).
 */
export class CourseNotOnSaleError extends ConflictError {
  constructor(courseSubscriptionId: string) {
    super('This course is no longer offered.', {
      code: 'COURSE_NOT_ON_SALE',
      courseSubscriptionId,
    });
  }
}

// ============================================================================
// A course plan's change of billing (Codex-4mxee.10.7, home-you U2)
// ============================================================================
//
// The membership's own rules (tier-move.ts): into yearly starts today, out of
// yearly waits for the year's end. Each refusal comes before Stripe is
// written to, with its own code in `details`.

/** The portal does not sell both billings now (off sale, or one Price gone). */
export class CoursePlanBillingNotSoldError extends ConflictError {
  constructor(courseSubscriptionId: string) {
    super('This portal is not offered monthly and yearly just now.', {
      code: 'COURSE_PLAN_BILLING_NOT_SOLD',
      courseSubscriptionId,
    });
  }
}

/** A payment is due: put it right first (Stripe is retrying the card). */
export class CoursePlanPaymentDueError extends ConflictError {
  constructor(courseSubscriptionId: string) {
    super('A payment is due. Update your card first, then change.', {
      code: 'COURSE_PLAN_PAYMENT_DUE',
      courseSubscriptionId,
    });
  }
}

/**
 * Into yearly, the card was declined: Stripe reverted the update, nothing
 * changed. The membership's code (`PAYMENT_REQUIRED`, 402), so the page
 * treats both alike. Its context goes to the client, so it never carries
 * Stripe's own words: the log line with the same `errorId` does.
 */
export class CoursePlanPaymentRequiredError extends ServiceError {
  constructor(context: {
    courseSubscriptionId: string;
    organizationId: string;
    billingInterval: 'month' | 'year';
    errorId: string;
    prorationDate: number;
    stripeMessage?: never;
  }) {
    super(
      'Your card was declined. Update your card and try again.',
      'PAYMENT_REQUIRED',
      402,
      context
    );
  }
}

/** Already billed that way, with nothing waiting: nothing to change. */
export class CoursePlanBillingUnchangedError extends ConflictError {
  constructor(courseSubscriptionId: string) {
    super('Your plan is already billed that way.', {
      code: 'COURSE_PLAN_BILLING_UNCHANGED',
      courseSubscriptionId,
    });
  }
}

/**
 * A preview the change no longer honours: too old, from the future, before
 * this period, or a price or a figure that differs now. The membership's
 * code, so the page treats both alike: review again.
 */
export class CoursePlanPreviewExpiredError extends ServiceError {
  constructor(context: {
    prorationDate: number;
    courseSubscriptionId: string;
  }) {
    super(
      'Prices changed. Review the change again.',
      'TIER_CHANGE_PREVIEW_EXPIRED',
      409,
      context
    );
  }
}

export class CourseSubscriptionPlanNotFoundError extends NotFoundError {
  constructor(courseId: string, context?: Record<string, unknown>) {
    super('No course subscription plan configured for this course', {
      courseId,
      code: 'COURSE_SUBSCRIPTION_PLAN_NOT_FOUND',
      ...context,
    });
  }
}

export class CourseSubscriptionPlanExistsError extends ConflictError {
  constructor(courseId: string) {
    super('A subscription plan already exists for this course', {
      courseId,
      code: 'COURSE_SUBSCRIPTION_PLAN_EXISTS',
    });
  }
}

/** Whoever was about to pay reads this on the checkout page. */
export class CoursePriceChangedError extends ConflictError {
  constructor(courseId: string) {
    super(
      'What this portal costs was changed just now. Please look at it again before you pay.',
      { courseId, code: 'COURSE_PRICE_CHANGED' }
    );
  }
}

export class AlreadyCourseSubscribedError extends ConflictError {
  constructor(userId: string, courseId: string) {
    super('User already has an active subscription to this course', {
      userId,
      courseId,
      code: 'ALREADY_COURSE_SUBSCRIBED',
    });
  }
}

// ============================================================================
// Connect Account Errors
// ============================================================================

export class ConnectAccountNotFoundError extends NotFoundError {
  constructor(orgId: string) {
    super('Stripe Connect account not found for this organization', {
      orgId,
      code: 'CONNECT_ACCOUNT_NOT_FOUND',
    });
  }
}

export class ConnectAccountNotReadyError extends BusinessLogicError {
  constructor(orgId: string) {
    super('Stripe Connect account is not fully onboarded', {
      orgId,
      code: 'CONNECT_ACCOUNT_NOT_READY',
    });
  }
}

/**
 * A live course's creator can't be paid yet, so it can't take a new way to
 * pay: a course plan, or one put back on sale (Codex-2hxff.14, owner decision
 * "Yes, same rule"). Same code and message as `@codex/content`'s
 * `CreatorPayoutsRequiredError`, so the Studio shows one message for all.
 *
 * Like it, the context never names the creator: it reaches the client
 * verbatim, and the caller is an org admin while the creator who can't be
 * paid is often another member (review round 2, as L5 did for the others).
 */
export class CreatorConnectRequiredError extends BusinessLogicError {
  constructor() {
    super(
      'Set up payouts before publishing paid or subscriber content. Complete Stripe Connect onboarding to receive payments.',
      { code: ERROR_CODES.CREATOR_CONNECT_REQUIRED }
    );
  }
}

/**
 * The PLATFORM's own Stripe account has not been enabled for Connect, so no
 * connected accounts can be created for ANY creator — `stripe.accounts.create`
 * throws a `StripeInvalidRequestError` ("You can only create new accounts if
 * you've signed up for Connect…").
 *
 * This is an operator/platform misconfiguration, NOT a creator error. It keeps
 * the honest 500 (the failure is genuinely server-side), but because it is a
 * typed `ServiceError` — not a raw Stripe throw — `mapErrorToResponse` surfaces
 * this specific `code` + `message` to the client verbatim instead of the
 * generic "An unexpected error occurred" masking (safe: we authored the
 * message, it leaks no Stripe internals). That distinct code is what lets the
 * studio show an actionable message and lets operators grep this failure apart
 * from ordinary 500s.
 *
 * Fix: enable Connect for the platform account at
 * https://dashboard.stripe.com/connect. Connect enablement is per-mode — test
 * and live must each be switched on separately.
 */
export class ConnectPlatformNotConfiguredError extends ServiceError {
  constructor(context?: Record<string, unknown>) {
    super(
      'Payments are not fully set up on this platform yet. Please try again later or contact support.',
      'CONNECT_PLATFORM_NOT_CONFIGURED',
      500,
      context
    );
  }
}

// ============================================================================
// Price-change errors (the hourly price-moves step, Codex-2hxff.86)
// ============================================================================

/**
 * The Stripe call that threw on one subscriber's path through
 * `schedulePriceChange` before any notice went out: the read, or one of the
 * same-amount path's two writes (the item swap, or clearing the pending
 * marker).
 */
export type PriceChangeStage =
  | 'read'
  | 'same_amount_swap'
  | 'same_amount_clear';

/**
 * Stripe threw at `stage`, so the step's alert can name the call that
 * failed: a failed write is not a failed read (review A round 2, correctness
 * #2). `cause` is Stripe's own error, and the refused-or-unknown judgement is
 * made on it. `currentPending` is the earlier change the subscription carried,
 * which a failed same-amount write may leave to land.
 *
 * It never reaches a client (the hourly step runs it; no request waits). Its
 * context holds the stage only: no Stripe message and no date.
 */
export class PriceChangeStageError extends InternalServiceError {
  readonly stage: PriceChangeStage;
  readonly currentPending: { priceId: string; from: Date } | null;

  constructor(
    stage: PriceChangeStage,
    currentPending: { priceId: string; from: Date } | null,
    cause: unknown
  ) {
    super(`Price change: Stripe failed at ${stage}`, { stage }, { cause });
    this.stage = stage;
    this.currentPending = currentPending;
  }
}
