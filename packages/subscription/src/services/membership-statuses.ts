/**
 * Which of a person's memberships of a space counts for what, by its status.
 */
import { SUBSCRIPTION_STATUS } from '@codex/constants';
import { subscriptions } from '@codex/database/schema';
import { desc, sql } from 'drizzle-orm';

/**
 * The statuses of a user's one live subscription to an org: the ones
 * `uq_active_subscription_per_user_org` allows once per user and org.
 */
export const LIVE_STATUSES = [
  SUBSCRIPTION_STATUS.ACTIVE,
  SUBSCRIPTION_STATUS.PAST_DUE,
  SUBSCRIPTION_STATUS.CANCELLING,
];

export function isLiveStatus(status: string): boolean {
  const live: readonly string[] = LIVE_STATUSES;
  return live.includes(status);
}

/**
 * A write from `from` to `to` would bring a row back to live: an old
 * subscription revived (an `unpaid` one paid), or a first payment completing.
 */
export function revives(from: string, to: string): boolean {
  return !isLiveStatus(from) && isLiveStatus(to);
}

/**
 * The ones a member finds on their pages and can end there. A paused one opens
 * nothing, and Stripe bills nothing for it, but it can start again.
 */
export const MEMBER_STATUSES = [...LIVE_STATUSES, SUBSCRIPTION_STATUS.PAUSED];

/** The running one before a paused one left behind it, then the newest. */
export const RUNNING_FIRST = [
  sql`${subscriptions.status} = ${SUBSCRIPTION_STATUS.PAUSED}`,
  desc(subscriptions.createdAt),
];
