/**
 * CoursePlanBillingService (Codex-4mxee.10.7, home-you MERGE.md U2): a
 * portal's own plan moves between monthly and yearly billing by the
 * membership's rule (owner, 2026-12-16; tier-move.ts):
 *
 *   - INTO yearly starts a new year today, charged now less what is left of
 *     the month (Codex-2hxff.96's switch: `billing_cycle_anchor: now`,
 *     `always_invoice`, the quote re-checked at confirm);
 *   - OUT of yearly waits for the year's end, nothing credited
 *     (Codex-2hxff.97);
 *   - only while the portal sells both.
 *
 * The pair mirrors the membership's `preview-tier-change` and `change-tier`:
 * the preview returns `prorationDate`, `quote` and `newRecurringAmountCents`,
 * and the change refuses a preview that is stale, a price that has moved,
 * or figures that differ now. Every read is scoped to the caller AND the
 * organisation the page is inside: anything else is the list's 404.
 *
 * Its own file beside CourseSubscriptionService, which is pinned at its size
 * (docs/architecture/rules.md#size). Cache: the course webhook bumps the
 * buyer's library and subscription keys on the `customer.subscription.
 * updated` this write causes (utils/course-buyer-invalidation.ts), as for
 * the course plan's Cancel and Reactivate.
 */

import { BILLING_INTERVAL, TIER_CHANGE_PREVIEW_TTL_MS } from '@codex/constants';
import {
  courseSubscriptionPlans,
  courseSubscriptions,
  courses,
  organizations,
} from '@codex/database/schema';
import { stripeErrorCode } from '@codex/purchase';
import {
  BaseService,
  ConflictError,
  describeThrown,
  InternalServiceError,
  type ServiceConfig,
  ValidationError,
} from '@codex/service-errors';
import type { CoursePlanBillingPreview } from '@codex/shared-types';
import type { ChangeCoursePlanBillingInput } from '@codex/validation';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type Stripe from 'stripe';
import {
  CoursePlanBillingNotSoldError,
  CoursePlanBillingUnchangedError,
  CoursePlanPaymentDueError,
  CoursePlanPaymentRequiredError,
  CoursePlanPreviewExpiredError,
  SubscriptionScheduledElsewhereError,
  TierChangeCancellingError,
} from '../errors';
import {
  isOurSchedule,
  readWaitingBilling,
  scheduleIdOf,
} from './billing-change';
import {
  type BillingPlan,
  type CourseBillingRefusal,
  decideCourseBillingChange,
  type Interval,
  type OwnedPlan,
  refuseOnRow,
} from './course-billing-rules';
import {
  callOffWaitingMove,
  type WaitDeps,
  writeOutOfYearly,
} from './course-billing-wait';
import {
  courseSubscriptionNotFound,
  LISTED_COURSE_SUBSCRIPTION_STATUSES,
  NO_WAITING_BILLING,
  toUserCourseSubscription,
  USER_COURSE_SUBSCRIPTION_COLUMNS,
  type UserCourseSubscription,
} from './course-subscription-cards';
import {
  addMonthsClamped,
  CLEAR_PENDING_PRICE_METADATA,
} from './pending-price-change';
import { tierChangeQuote } from './tier-move';

/** As the membership's (subscription-service.ts): a preview made "now" by a fast clock. */
const PRORATION_DATE_CLOCK_SKEW_MS = 60 * 1000;

export class CoursePlanBillingService extends BaseService {
  private readonly stripe: Stripe;

  constructor(config: ServiceConfig, stripe: Stripe) {
    super(config);
    this.stripe = stripe;
  }

  /**
   * What moving the plan to `billingInterval` costs. Into yearly asks Stripe
   * for the invoice the change would make now; out of yearly asks nothing
   * (nothing happens today) and reads the live period end.
   */
  async previewBillingChange(
    userId: string,
    organizationId: string,
    courseSubscriptionId: string,
    billingInterval: Interval
  ): Promise<CoursePlanBillingPreview> {
    try {
      const plan = await this.plan(
        userId,
        organizationId,
        courseSubscriptionId,
        billingInterval
      );
      const prorationDate = Math.floor(Date.now() / 1000);
      if (plan.kind === 'into_yearly') {
        return await this.previewIntoYearly(plan, prorationDate);
      }
      return {
        amountDueCents: 0,
        prorationLineItems: [],
        newRecurringAmountCents: plan.prices.priceMonthly,
        newRecurringInterval: BILLING_INTERVAL.MONTH,
        prorationDate,
        takesEffect: 'period_end',
        nextBillAt: new Date(plan.item.current_period_end * 1000).toISOString(),
      };
    } catch (error) {
      this.handleError(error, 'previewBillingChange');
    }
  }

  /**
   * Make the change the preview showed. Refused with
   * `TIER_CHANGE_PREVIEW_EXPIRED`, before Stripe is written to, when the
   * preview is too old, from the future or before this period, when the
   * price it showed is not the one on sale now, or (into yearly) when a
   * fresh preview's figures differ from its `quote`. Into yearly, a declined
   * card is `PAYMENT_REQUIRED` (402) and Stripe changes nothing.
   */
  async changeBilling(
    userId: string,
    organizationId: string,
    courseSubscriptionId: string,
    input: Omit<ChangeCoursePlanBillingInput, 'organizationId'>
  ): Promise<UserCourseSubscription> {
    try {
      const plan = await this.plan(
        userId,
        organizationId,
        courseSubscriptionId,
        input.billingInterval,
        (row) => this.assertPreviewCurrent(input.prorationDate, row)
      );
      const expired = () =>
        new CoursePlanPreviewExpiredError({
          prorationDate: input.prorationDate,
          courseSubscriptionId,
        });
      const price =
        plan.kind === 'into_yearly'
          ? plan.prices.priceAnnual
          : plan.prices.priceMonthly;
      if (input.newRecurringAmountCents !== price) throw expired();

      if (plan.kind === 'into_yearly') {
        if (!input.quote) {
          throw new ValidationError(
            'A move to yearly billing needs the quote its preview returned.',
            { courseSubscriptionId }
          );
        }
        const now = Math.floor(Date.now() / 1000);
        const fresh = await this.previewIntoYearly(plan, now);
        if (fresh.quote !== input.quote) throw expired();
        await this.writeIntoYearly(plan, userId, organizationId, input);
      } else {
        await writeOutOfYearly(this.waitDeps(), plan, organizationId, input);
        await this.mirrorWaiting(plan.row.id, {
          pendingBillingInterval: BILLING_INTERVAL.MONTH,
          pendingAmountCents: plan.prices.priceMonthly,
        });
      }
      return await this.card(userId, courseSubscriptionId);
    } catch (error) {
      this.handleError(error, 'changeBilling');
    }
  }

  // ─── Into yearly ─────────────────────────────────────────────────────────

  /**
   * Stripe's preview of the move into yearly made now: a new year from
   * `at`, the unused month credited, every line shown so they add up to the
   * charge. Its `quote` is what the confirm re-checks: Stripe refuses
   * `proration_date` with `billing_cycle_anchor: now`, so the write cannot
   * be pinned to the preview (as the membership's `previewNow`).
   */
  private async previewIntoYearly(
    plan: BillingPlan,
    at: number
  ): Promise<CoursePlanBillingPreview> {
    const preview = await this.stripe.invoices.createPreview({
      subscription: plan.row.stripeSubscriptionId,
      subscription_details: {
        items: [{ id: plan.item.id, price: plan.prices.annualPriceId }],
        proration_behavior: 'always_invoice',
        billing_cycle_anchor: { type: 'now' },
      },
    });
    const prorationLineItems = preview.lines.data.map((line) => ({
      description: line.description,
      amountCents: line.amount,
    }));
    const nextBillAt = new Date(addMonthsClamped(at, 12) * 1000);
    return {
      amountDueCents: preview.amount_due,
      prorationLineItems,
      newRecurringAmountCents: plan.prices.priceAnnual,
      newRecurringInterval: BILLING_INTERVAL.YEAR,
      prorationDate: at,
      takesEffect: 'now',
      nextBillAt: nextBillAt.toISOString(),
      quote: tierChangeQuote({
        amountDueCents: preview.amount_due,
        lineAmountsCents: prorationLineItems.map((line) => line.amountCents),
        nextBillAt,
      }),
    };
  }

  /**
   * The write: the yearly Price on the item, a new year from now, the unused
   * month credited and the rest charged at once. The charge must clear
   * (`error_if_incomplete`): on 402 Stripe reverts the update. A pending
   * price change belonged to the monthly Price, so it goes (as the
   * membership's change now). A schedule of ours left from an earlier change
   * of billing is let go first: an item write would split its phase.
   */
  private async writeIntoYearly(
    plan: BillingPlan,
    userId: string,
    organizationId: string,
    input: { prorationDate: number }
  ): Promise<void> {
    const { row, prices, item, schedule } = plan;
    if (schedule) {
      await this.stripe.subscriptionSchedules.release(
        schedule.id,
        {},
        {
          idempotencyKey: `course-billing-release_${schedule.id}_${input.prorationDate}`,
        }
      );
    }
    let updated: Stripe.Subscription;
    try {
      updated = await this.stripe.subscriptions.update(
        row.stripeSubscriptionId,
        {
          items: [{ id: item.id, price: prices.annualPriceId }],
          proration_behavior: 'always_invoice',
          billing_cycle_anchor: { type: 'now' },
          payment_behavior: 'error_if_incomplete',
          metadata: CLEAR_PENDING_PRICE_METADATA,
        },
        // Per plan, Price and preview: a double click replays; a later
        // preview is a new change.
        {
          idempotencyKey: `course-billing-year_${row.id}_${prices.annualPriceId}_${input.prorationDate}`,
        }
      );
    } catch (stripeError) {
      if ((stripeError as { statusCode?: number })?.statusCode === 402) {
        // Stripe's own words are logged, never returned (Codex-2hxff.23).
        const errorId = crypto.randomUUID();
        this.obs.warn('Course plan move to yearly declined by Stripe', {
          errorId,
          courseSubscriptionId: row.id,
          code: stripeErrorCode(stripeError),
        });
        throw new CoursePlanPaymentRequiredError({
          courseSubscriptionId: row.id,
          organizationId,
          billingInterval: BILLING_INTERVAL.YEAR,
          errorId,
          prorationDate: input.prorationDate,
        });
      }
      throw stripeError;
    }

    // Stripe has changed; the row follows at once so the page shows it. If
    // this write fails, the `customer.subscription.updated` it caused mirrors
    // the interval, price and period (as the membership's BUG-020).
    const newItem = updated.items?.data?.[0];
    try {
      await this.db
        .update(courseSubscriptions)
        .set({
          billingInterval: BILLING_INTERVAL.YEAR,
          amountCents: prices.priceAnnual,
          ...NO_WAITING_BILLING,
          ...(newItem && {
            currentPeriodStart: new Date(newItem.current_period_start * 1000),
            currentPeriodEnd: new Date(newItem.current_period_end * 1000),
          }),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(courseSubscriptions.id, row.id),
            isNull(courseSubscriptions.endedAt)
          )
        );
    } catch (dbError) {
      this.obs.error(
        'Course plan moved to yearly at Stripe; the row did not follow, the webhook will',
        {
          courseSubscriptionId: row.id,
          error: dbError instanceof Error ? dbError.message : String(dbError),
        }
      );
    }
    this.obs.info('course_subscription.moved_to_yearly', {
      courseSubscriptionId: row.id,
      userId,
    });
  }

  // ─── Calling off a move to monthly ───────────────────────────────────────

  /**
   * Stay yearly: call off a move to monthly before the year's end (the
   * membership's Keep for a waiting change of billing). Our schedule goes,
   * then the record: the year renews yearly, nothing is charged. Nothing
   * waiting (none chosen, or it has landed): unchanged. Allowed while a
   * payment is due or the plan is set to cancel: it only takes a change away.
   */
  async keepCurrentBilling(
    userId: string,
    organizationId: string,
    courseSubscriptionId: string
  ): Promise<UserCourseSubscription> {
    try {
      const row = await this.ownedPlan(
        userId,
        organizationId,
        courseSubscriptionId
      );
      const live = await this.stripe.subscriptions.retrieve(
        row.stripeSubscriptionId
      );
      const schedule = await this.ourScheduleOrThrow(live, organizationId);
      if (await callOffWaitingMove(this.stripe, row, live, schedule)) {
        this.obs.info('course_subscription.kept_yearly', {
          courseSubscriptionId: row.id,
          userId,
        });
      }
      // Nothing waits at Stripe now, so nothing waits on the row either.
      await this.mirrorWaiting(row.id, NO_WAITING_BILLING);
      return await this.card(userId, courseSubscriptionId);
    } catch (error) {
      this.handleError(error, 'keepCurrentBilling');
    }
  }

  /**
   * The row's waiting change of billing follows Stripe at once, so the list
   * shows it (or its end) before the webhook lands. If this write fails, the
   * `customer.subscription.updated` the Stripe write caused mirrors it.
   */
  private async mirrorWaiting(
    courseSubscriptionId: string,
    waiting: {
      pendingBillingInterval: Interval | null;
      pendingAmountCents: number | null;
    }
  ): Promise<void> {
    try {
      await this.db
        .update(courseSubscriptions)
        .set({ ...waiting, updatedAt: new Date() })
        .where(
          and(
            eq(courseSubscriptions.id, courseSubscriptionId),
            isNull(courseSubscriptions.endedAt)
          )
        );
    } catch (dbError) {
      this.obs.error(
        'Course plan billing changed at Stripe; the row did not follow, the webhook will',
        { courseSubscriptionId, error: describeThrown(dbError) }
      );
    }
  }

  /** What the waiting-move writes (course-billing-wait.ts) work with. */
  private waitDeps(): WaitDeps {
    return {
      stripe: this.stripe,
      obs: this.obs,
      environment: this.environment,
    };
  }

  // ─── Reads ───────────────────────────────────────────────────────────────

  /**
   * The change and everything it works from; every refusal before Stripe is
   * written to. `beforeStripe` runs once our row passes, before Stripe is
   * read (the confirm's preview-age check).
   */
  private async plan(
    userId: string,
    organizationId: string,
    courseSubscriptionId: string,
    target: Interval,
    beforeStripe?: (row: OwnedPlan) => void
  ): Promise<BillingPlan> {
    const row = await this.ownedPlan(
      userId,
      organizationId,
      courseSubscriptionId
    );
    // Our row's refusals first, so a refused change never reads Stripe.
    const prices = row.courseOffSale ? null : row.onSale;
    const early = refuseOnRow({
      status: row.status,
      disputed: row.disputedAt !== null,
      cancelling: row.cancelAtPeriodEnd,
      sellsBoth: prices !== null,
    });
    if (early) this.refuse(early, row.id, organizationId);
    if (!prices) throw new CoursePlanBillingNotSoldError(row.id);
    beforeStripe?.(row);

    const live = await this.stripe.subscriptions.retrieve(
      row.stripeSubscriptionId
    );
    const item = live.items.data[0];
    if (!item) {
      throw new InternalServiceError('A course subscription has no item', {
        courseSubscriptionId: row.id,
      });
    }
    const schedule = await this.ourScheduleOrThrow(live, organizationId);
    const verdict = decideCourseBillingChange({
      status: row.status,
      disputed: row.disputedAt !== null,
      cancelling: row.cancelAtPeriodEnd || live.cancel_at_period_end === true,
      sellsBoth: true,
      currentInterval:
        item.price.recurring?.interval === BILLING_INTERVAL.YEAR
          ? BILLING_INTERVAL.YEAR
          : BILLING_INTERVAL.MONTH,
      waitingInterval: readWaitingBilling(live.metadata)?.interval ?? null,
      target,
    });
    if ('refused' in verdict) {
      this.refuse(verdict.refused, row.id, organizationId);
    }
    return { kind: verdict.kind, row, prices, live, item, schedule };
  }

  private refuse(
    refusal: CourseBillingRefusal,
    courseSubscriptionId: string,
    organizationId: string
  ): never {
    switch (refusal) {
      case 'disputed':
        throw new ConflictError(
          'The plan cannot be changed while a payment dispute on it is open.',
          { code: 'SUBSCRIPTION_DISPUTED', courseSubscriptionId }
        );
      case 'payment_due':
        throw new CoursePlanPaymentDueError(courseSubscriptionId);
      case 'cancelling':
        throw new TierChangeCancellingError(organizationId);
      case 'not_sold':
        throw new CoursePlanBillingNotSoldError(courseSubscriptionId);
      case 'unchanged':
        throw new CoursePlanBillingUnchangedError(courseSubscriptionId);
      case 'keep_first':
        throw new ConflictError(
          'A move to monthly is already set for the end of your year. Stay yearly to keep it as it is.',
          { code: 'PENDING_MOVE_KEEP_FIRST', courseSubscriptionId }
        );
    }
  }

  /**
   * The schedule attached to `live` when it is ours (billing-change.ts), or
   * null. Someone else's (made in the Stripe Dashboard, say) is refused
   * with one alert for support: writing through it would split its phases.
   */
  private async ourScheduleOrThrow(
    live: Stripe.Subscription,
    organizationId: string
  ): Promise<Stripe.SubscriptionSchedule | null> {
    const scheduleId = scheduleIdOf(live);
    if (!scheduleId) return null;
    const schedule =
      await this.stripe.subscriptionSchedules.retrieve(scheduleId);
    if (isOurSchedule(schedule, live.metadata)) return schedule;
    const errorId = crypto.randomUUID();
    this.obs.error(
      'Course subscription is managed by a Stripe schedule that is not ours; nothing was changed',
      { errorId, stripeSubscriptionId: live.id, stripeScheduleId: scheduleId }
    );
    throw new SubscriptionScheduledElsewhereError(organizationId, errorId);
  }

  /** As the membership's: a preview's date stands for the TTL, inside this period. */
  private assertPreviewCurrent(prorationDate: number, row: OwnedPlan): void {
    const now = Date.now();
    const at = prorationDate * 1000;
    if (
      at < now - TIER_CHANGE_PREVIEW_TTL_MS ||
      at > now + PRORATION_DATE_CLOCK_SKEW_MS ||
      prorationDate < Math.floor(row.currentPeriodStart.getTime() / 1000)
    ) {
      throw new CoursePlanPreviewExpiredError({
        prorationDate,
        courseSubscriptionId: row.id,
      });
    }
  }

  /**
   * The caller's course plan at the org that a change acts on: one the list
   * shows (live, not ended, not a duplicate), whose course the org owns.
   * Anything else, another person's or another org's included, is the
   * list's 404. The plan on sale is the course's live plan row.
   */
  private async ownedPlan(
    userId: string,
    organizationId: string,
    courseSubscriptionId: string
  ): Promise<OwnedPlan> {
    const [row] = await this.db
      .select({
        id: courseSubscriptions.id,
        stripeSubscriptionId: courseSubscriptions.stripeSubscriptionId,
        status: courseSubscriptions.status,
        cancelAtPeriodEnd: courseSubscriptions.cancelAtPeriodEnd,
        disputedAt: courseSubscriptions.disputedAt,
        currentPeriodStart: courseSubscriptions.currentPeriodStart,
        courseOffSaleAt: courses.offSaleAt,
        courseDeletedAt: courses.deletedAt,
        planActive: courseSubscriptionPlans.isActive,
        planDeletedAt: courseSubscriptionPlans.deletedAt,
        priceMonthly: courseSubscriptionPlans.priceMonthly,
        priceAnnual: courseSubscriptionPlans.priceAnnual,
        monthlyPriceId: courseSubscriptionPlans.stripePriceMonthlyId,
        annualPriceId: courseSubscriptionPlans.stripePriceAnnualId,
      })
      .from(courseSubscriptions)
      .innerJoin(courses, eq(courses.id, courseSubscriptions.courseId))
      .leftJoin(
        courseSubscriptionPlans,
        eq(courseSubscriptionPlans.courseId, courseSubscriptions.courseId)
      )
      .where(
        and(
          eq(courseSubscriptions.id, courseSubscriptionId),
          eq(courseSubscriptions.userId, userId),
          eq(courses.organizationId, organizationId),
          inArray(
            courseSubscriptions.status,
            LISTED_COURSE_SUBSCRIPTION_STATUSES
          ),
          isNull(courseSubscriptions.endedAt),
          isNull(courseSubscriptions.duplicateOfCourseSubscriptionId)
        )
      )
      .limit(1);
    if (!row) throw courseSubscriptionNotFound(courseSubscriptionId);
    const live =
      row.planActive === true &&
      row.planDeletedAt === null &&
      row.priceMonthly !== null &&
      row.priceAnnual !== null &&
      row.monthlyPriceId !== null &&
      row.annualPriceId !== null;
    return {
      id: row.id,
      stripeSubscriptionId: row.stripeSubscriptionId,
      status: row.status,
      cancelAtPeriodEnd: row.cancelAtPeriodEnd,
      disputedAt: row.disputedAt,
      currentPeriodStart: row.currentPeriodStart,
      courseOffSale:
        row.courseOffSaleAt !== null || row.courseDeletedAt !== null,
      onSale: live
        ? {
            priceMonthly: row.priceMonthly ?? 0,
            priceAnnual: row.priceAnnual ?? 0,
            monthlyPriceId: row.monthlyPriceId ?? '',
            annualPriceId: row.annualPriceId ?? '',
          }
        : null,
    };
  }

  /** The plan's card as the list reads it, after a change. */
  private async card(
    userId: string,
    courseSubscriptionId: string
  ): Promise<UserCourseSubscription> {
    const [row] = await this.db
      .select(USER_COURSE_SUBSCRIPTION_COLUMNS)
      .from(courseSubscriptions)
      .innerJoin(courses, eq(courses.id, courseSubscriptions.courseId))
      .leftJoin(organizations, eq(organizations.id, courses.organizationId))
      .where(
        and(
          eq(courseSubscriptions.id, courseSubscriptionId),
          eq(courseSubscriptions.userId, userId)
        )
      )
      .limit(1);
    if (!row) throw courseSubscriptionNotFound(courseSubscriptionId);
    return toUserCourseSubscription(row);
  }
}
