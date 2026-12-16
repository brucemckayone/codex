/**
 * MembershipBillingService (Codex-4mxee.10.7, home-you MERGE.md U1/U2): the
 * Stripe reads of Your membership inside an organisation.
 *
 *   - each live plan's card (`GET /subscriptions/payment-method`);
 *   - every plan's invoices as one list (`GET /subscriptions/invoices`);
 *   - a one-off purchase's receipt (`GET /purchases/:id/receipt`).
 *
 * Every read starts from our own rows, scoped to the viewer AND the
 * organisation, so nothing here reaches a subscription or a purchase that
 * is not the viewer's at that organisation. The Stripe side is
 * plan-billing.ts. Never cached: money reads are fresh.
 *
 * Its own file, not SubscriptionService's or PurchaseService's: those money
 * files are pinned at their size (docs/architecture/rules.md#size).
 */

import { SUBSCRIPTION_STATUS } from '@codex/constants';
import {
  courseSubscriptions,
  courses,
  purchases,
  subscriptions,
  subscriptionTiers,
} from '@codex/database/schema';
import { PurchaseNotFoundError } from '@codex/purchase';
import {
  BaseService,
  NotFoundError,
  type ServiceConfig,
} from '@codex/service-errors';
import type {
  PlanInvoicePage,
  PlanPaymentMethod,
  PurchaseReceipt,
} from '@codex/shared-types';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import type Stripe from 'stripe';
import {
  type BillingPlanRef,
  listPlanInvoices,
  readPlanPaymentMethods,
} from './plan-billing';

/** What still bills: the statuses Account › Subscriptions lists. */
const LIVE_STATUSES = [
  SUBSCRIPTION_STATUS.ACTIVE,
  SUBSCRIPTION_STATUS.PAST_DUE,
  SUBSCRIPTION_STATUS.CANCELLING,
  SUBSCRIPTION_STATUS.PAUSED,
];

export class MembershipBillingService extends BaseService {
  private readonly stripe: Stripe;

  constructor(config: ServiceConfig, stripe: Stripe) {
    super(config);
    this.stripe = stripe;
  }

  /** The card each of the viewer's live plans at `organizationId` pays with. */
  async getPlanPaymentMethods(
    userId: string,
    organizationId: string
  ): Promise<PlanPaymentMethod[]> {
    try {
      const plans = await this.orgPlanRefs(userId, organizationId, 'live');
      return await readPlanPaymentMethods(this.stripe, plans);
    } catch (error) {
      this.handleError(error, 'getPlanPaymentMethods');
    }
  }

  /**
   * The invoices of every plan the viewer has held at `organizationId`,
   * ended ones included (a receipt outlives its plan), newest first.
   */
  async listPlanInvoices(
    userId: string,
    organizationId: string,
    page: { limit: number; cursor?: string }
  ): Promise<PlanInvoicePage> {
    try {
      const plans = await this.orgPlanRefs(userId, organizationId, 'all');
      return await listPlanInvoices(this.stripe, plans, page);
    } catch (error) {
      this.handleError(error, 'listPlanInvoices');
    }
  }

  /**
   * Where a one-off purchase's Stripe receipt is: the charge's own
   * `receipt_url`. Scoped by the id, the buyer AND the organisation: another
   * person's purchase, or one made at another organisation, is the same 404
   * as one that does not exist, so it never confirms one exists. A purchase
   * with no charge (nothing was paid) has no receipt: also a 404.
   */
  async getPurchaseReceipt(
    purchaseId: string,
    userId: string,
    organizationId: string
  ): Promise<PurchaseReceipt> {
    try {
      const [purchase] = await this.db
        .select({ paymentIntentId: purchases.stripePaymentIntentId })
        .from(purchases)
        .where(
          and(
            eq(purchases.id, purchaseId),
            eq(purchases.customerId, userId),
            eq(purchases.organizationId, organizationId)
          )
        )
        .limit(1);
      if (!purchase) throw new PurchaseNotFoundError(purchaseId);

      const intent = purchase.paymentIntentId
        ? await this.stripe.paymentIntents.retrieve(purchase.paymentIntentId, {
            expand: ['latest_charge'],
          })
        : null;
      const charge = intent?.latest_charge;
      const receiptUrl =
        charge && typeof charge !== 'string' ? charge.receipt_url : null;
      if (!receiptUrl) {
        throw new NotFoundError('This purchase has no receipt', {
          code: 'RECEIPT_NOT_FOUND',
          purchaseId,
        });
      }
      return { receiptUrl };
    } catch (error) {
      this.handleError(error, 'getPurchaseReceipt');
    }
  }

  /**
   * The viewer's plans at one organisation: the membership first, then the
   * course plans, newest first. A course plan belongs to the organisation
   * that owns its course. `live` is what still bills (not ended); `all` adds
   * the ended ones. A duplicate is never one: it was cancelled and refunded
   * in full, and granted nothing.
   */
  private async orgPlanRefs(
    userId: string,
    organizationId: string,
    which: 'live' | 'all'
  ): Promise<BillingPlanRef[]> {
    const live = which === 'live';
    const [memberships, coursePlans] = await Promise.all([
      this.db
        .select({
          id: subscriptions.id,
          status: subscriptions.status,
          stripeSubscriptionId: subscriptions.stripeSubscriptionId,
          stripeCustomerId: subscriptions.stripeCustomerId,
          planName: subscriptionTiers.name,
        })
        .from(subscriptions)
        .leftJoin(
          subscriptionTiers,
          eq(subscriptionTiers.id, subscriptions.tierId)
        )
        .where(
          and(
            eq(subscriptions.userId, userId),
            eq(subscriptions.organizationId, organizationId),
            isNull(subscriptions.duplicateOfSubscriptionId),
            ...(live
              ? [
                  inArray(subscriptions.status, LIVE_STATUSES),
                  isNull(subscriptions.endedAt),
                ]
              : [])
          )
        )
        .orderBy(desc(subscriptions.createdAt)),
      this.db
        .select({
          id: courseSubscriptions.id,
          status: courseSubscriptions.status,
          stripeSubscriptionId: courseSubscriptions.stripeSubscriptionId,
          stripeCustomerId: courseSubscriptions.stripeCustomerId,
          planName: courses.title,
        })
        .from(courseSubscriptions)
        .innerJoin(courses, eq(courses.id, courseSubscriptions.courseId))
        .where(
          and(
            eq(courseSubscriptions.userId, userId),
            eq(courses.organizationId, organizationId),
            isNull(courseSubscriptions.duplicateOfCourseSubscriptionId),
            ...(live
              ? [
                  inArray(courseSubscriptions.status, LIVE_STATUSES),
                  isNull(courseSubscriptions.endedAt),
                ]
              : [])
          )
        )
        .orderBy(desc(courseSubscriptions.createdAt)),
    ]);
    return [
      ...memberships.map((row) => ({
        kind: 'membership' as const,
        ...row,
        planName: row.planName ?? '',
      })),
      ...coursePlans.map((row) => ({ kind: 'course' as const, ...row })),
    ];
  }
}
