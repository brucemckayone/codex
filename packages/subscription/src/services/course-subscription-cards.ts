/**
 * Account › Subscriptions' course cards (Codex-2hxff.52, C1; data design
 * §6.3): what a subscriber reads of their own course subscriptions, and the
 * filters and keys every read and write of one is built from. Moved out of
 * course-subscription-service.ts, which is pinned at its size
 * (docs/architecture/rules.md#size), unchanged, so Your membership's course
 * plans (Codex-4mxee.10.7) build on the same pieces.
 */

import { BILLING_INTERVAL, SUBSCRIPTION_STATUS } from '@codex/constants';
import { toIso } from '@codex/database';
import {
  courseSubscriptions,
  courses,
  organizations,
} from '@codex/database/schema';
import { InternalServiceError, NotFoundError } from '@codex/service-errors';
import type { WaitingPlanBilling } from '@codex/shared-types';
import { type SQL, sql } from 'drizzle-orm';
import type Stripe from 'stripe';
import { readWaitingBilling } from './billing-change';

/** The course subscription statuses Account › Subscriptions lists. */
export const LISTED_COURSE_SUBSCRIPTION_STATUSES = [
  SUBSCRIPTION_STATUS.ACTIVE,
  SUBSCRIPTION_STATUS.PAST_DUE,
  SUBSCRIPTION_STATUS.CANCELLING,
  SUBSCRIPTION_STATUS.PAUSED,
];

/**
 * A course subscription as its subscriber reads it on Account ›
 * Subscriptions (Codex-2hxff.52, C1; data design §6.3). Dates are ISO.
 */
export interface UserCourseSubscription {
  id: string;
  status: string;
  billingInterval: 'month' | 'year';
  /** What it bills each period; null until a webhook or the backfill wrote it. */
  amountCents: number | null;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  disputedAt: string | null;
  /**
   * A move to the other billing waiting for the end of this period (out of
   * yearly, Codex-4mxee.10.7); null when none waits. Stay yearly calls it off.
   */
  waitingBilling: WaitingPlanBilling | null;
  /**
   * Set to cancel, and the course is still offered: Reactivate is offered. A
   * plan that only stopped taking new subscribers may be reactivated (Q6).
   */
  canReactivate: boolean;
  course: {
    id: string;
    title: string;
    slug: string;
    /** No longer offered: off sale (Codex-2hxff.64) or deleted. */
    offSale: boolean;
  };
  organization: {
    id: string;
    name: string;
    slug: string;
    logoUrl: string | null;
  } | null;
}
/** A filter built from defined parts, narrowed rather than asserted. */
export function definedFilter(filter: SQL | undefined): SQL {
  if (!filter) {
    throw new InternalServiceError(
      'A course subscription filter could not be built'
    );
  }
  return filter;
}

/** Not the caller's, or not one the list shows: the same answer either way. */
export function courseSubscriptionNotFound(courseSubscriptionId: string) {
  return new NotFoundError('Course subscription not found', {
    code: 'COURSE_SUBSCRIPTION_NOT_FOUND',
    courseSubscriptionId,
  });
}

/**
 * The Stripe key of a cancel or a reactivate. Per period and per row
 * version: cancel, reactivate, then cancel again inside Stripe's 24 hours
 * makes a new write instead of replaying the first and doing nothing (the
 * bug a per-subscription resume key had, SUB-13).
 */
export function courseToggleKey(
  action: 'course-cancel' | 'course-reactivate',
  row: { id: string; currentPeriodEnd: Date; updatedAt: Date }
): string {
  return `${action}:${row.id}:${Math.floor(row.currentPeriodEnd.getTime() / 1000)}:${row.updatedAt.getTime()}`;
}

/** What a course card is read from: our row, its course and its organisation. */
export const USER_COURSE_SUBSCRIPTION_COLUMNS = {
  id: courseSubscriptions.id,
  status: courseSubscriptions.status,
  billingInterval: courseSubscriptions.billingInterval,
  amountCents: courseSubscriptions.amountCents,
  currentPeriodEnd: courseSubscriptions.currentPeriodEnd,
  cancelAtPeriodEnd: courseSubscriptions.cancelAtPeriodEnd,
  disputedAt: courseSubscriptions.disputedAt,
  pendingBillingInterval: courseSubscriptions.pendingBillingInterval,
  pendingAmountCents: courseSubscriptions.pendingAmountCents,
  courseId: courses.id,
  courseTitle: courses.title,
  courseSlug: courses.slug,
  courseOffSaleAt: courses.offSaleAt,
  courseDeletedAt: courses.deletedAt,
  orgId: organizations.id,
  orgName: organizations.name,
  orgSlug: organizations.slug,
  orgLogoUrl: organizations.logoUrl,
};

/** No change of billing waits: what Cancel and a move into yearly write. */
export const NO_WAITING_BILLING = {
  pendingBillingInterval: null,
  pendingAmountCents: null,
};

export function toUserCourseSubscription(row: {
  id: string;
  status: string;
  billingInterval: string;
  amountCents: number | null;
  currentPeriodEnd: Date;
  cancelAtPeriodEnd: boolean;
  disputedAt: Date | null;
  pendingBillingInterval: string | null;
  pendingAmountCents: number | null;
  courseId: string;
  courseTitle: string;
  courseSlug: string;
  courseOffSaleAt: Date | null;
  courseDeletedAt: Date | null;
  orgId: string | null;
  orgName: string | null;
  orgSlug: string | null;
  orgLogoUrl: string | null;
}): UserCourseSubscription {
  const offSale = row.courseOffSaleAt !== null || row.courseDeletedAt !== null;
  return {
    id: row.id,
    status: row.status,
    billingInterval:
      row.billingInterval === BILLING_INTERVAL.YEAR
        ? BILLING_INTERVAL.YEAR
        : BILLING_INTERVAL.MONTH,
    amountCents: row.amountCents,
    currentPeriodEnd: row.currentPeriodEnd.toISOString(),
    cancelAtPeriodEnd: row.cancelAtPeriodEnd,
    disputedAt: toIso(row.disputedAt),
    waitingBilling:
      (row.pendingBillingInterval === BILLING_INTERVAL.MONTH ||
        row.pendingBillingInterval === BILLING_INTERVAL.YEAR) &&
      row.pendingAmountCents !== null
        ? {
            interval: row.pendingBillingInterval,
            amountCents: row.pendingAmountCents,
            effectiveAt: row.currentPeriodEnd.toISOString(),
          }
        : null,
    canReactivate: row.cancelAtPeriodEnd && !offSale,
    course: {
      id: row.courseId,
      title: row.courseTitle,
      slug: row.courseSlug,
      offSale,
    },
    organization:
      row.orgId && row.orgName && row.orgSlug
        ? {
            id: row.orgId,
            name: row.orgName,
            slug: row.orgSlug,
            logoUrl: row.orgLogoUrl,
          }
        : null,
  };
}

/**
 * Only the course subscriptions whose course `organizationId` owns (Your
 * membership inside the org, Codex-4mxee.10.7). The course's own
 * organisation decides, never the row's denormalised copy of it.
 */
export function courseOwnedBy(organizationId: string): SQL {
  return sql`${courseSubscriptions.courseId} in (select ${courses.id} from ${courses} where ${courses.organizationId} = ${organizationId})`;
}

/** Pence as the emails print them (GBP). */
export function formatPounds(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}

/**
 * What `customer.subscription.updated` mirrors of the item: its price and,
 * since a course plan can now change its billing (Codex-4mxee.10.7), its
 * interval. A field Stripe did not send is left as the row has it. And the
 * waiting change of billing from the subscription's record, always: one
 * whose billing the item already has has landed, so nothing waits (as the
 * membership's mapper, stripe-status-mapper.ts).
 */
export function mirroredBilling(
  item: Pick<Stripe.SubscriptionItem, 'price'> | undefined,
  metadata: Record<string, string> | null | undefined
): {
  amountCents?: number;
  billingInterval?: 'month' | 'year';
  pendingBillingInterval: 'month' | 'year' | null;
  pendingAmountCents: number | null;
} {
  const amount = item?.price?.unit_amount;
  const interval = item?.price?.recurring?.interval;
  const billingInterval =
    interval === BILLING_INTERVAL.MONTH
      ? BILLING_INTERVAL.MONTH
      : interval === BILLING_INTERVAL.YEAR
        ? BILLING_INTERVAL.YEAR
        : undefined;
  const read = readWaitingBilling(metadata);
  const waiting = read && read.interval !== billingInterval ? read : null;
  return {
    ...(typeof amount === 'number' && { amountCents: amount }),
    ...(billingInterval && { billingInterval }),
    pendingBillingInterval: waiting?.interval ?? null,
    pendingAmountCents: waiting?.amountCents ?? null,
  };
}
