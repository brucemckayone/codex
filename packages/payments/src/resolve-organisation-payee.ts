/**
 * Who is paid the organisation's part of a sale (Codex-2hxff.2;
 * docs/payments/connect-and-payouts.md → Organisation ownership).
 *
 * The organisation slice of any payment — one-off purchase, tier invoice or
 * course-subscription invoice — and the no-agreement creator pool
 * (`creator_payout_to_owner`) go to the organisation's OWNER AT THE TIME OF THE
 * SALE, not the owner when the webhook is processed. A webhook can arrive hours
 * late on a Stripe retry; asking "who owns it now?" then would pay a new owner
 * for a sale the previous owner made. `organization_ownership_periods` answers
 * the time question: the period with `started_at <= at AND (ended_at IS NULL OR
 * ended_at > at)`.
 *
 * `at` is the same instant the agreement resolver uses
 * (`findActiveCreatorAgreementShare`): the payment time for a purchase, the
 * invoice's `created` for a subscription. One clock, so which agreements apply
 * and who receives the organisation's part are decided together.
 *
 * When no period covers `at`, nobody owned the organisation then. Its money
 * goes to the NEXT owner — the same rule as the held `no_owner` slices,
 * which are handed to the owner support assigns (owner decision 2026-10-18,
 * Codex-2hxff.37):
 *   - a period starts after `at` (a sale before the org's backfilled
 *     `created_at`, or in a gap an owner left) → that period's owner;
 *   - none does (the last owner left and nobody has been assigned) →
 *     undefined, so the caller holds the slice as `no_owner`. Never a
 *     former owner: they no longer own the organisation.
 *   - no periods at all (an org inserted outside `createOrganization`: an old
 *     seed, a test fixture) → the single active owner membership, which the
 *     `uq_org_memberships_one_active_owner` index makes unambiguous.
 * Each is logged as a warning: none should happen in normal operation.
 *
 * Returns the payee even when they have no Connect account (`account`
 * undefined): the caller records a pending payout in that user's name, and
 * pending rows keep their `user_id` for life — an old owner's pending money
 * drains to the old owner. Returns undefined only when there is nobody to pay.
 *
 * The retired `organizations.primary_connect_account_user_id` pin is not read:
 * ownership decides, so the payee cannot drift from the owner.
 */

import type { DatabaseClient } from '@codex/database';
import {
  organizationMemberships,
  organizationOwnershipPeriods,
  stripeConnectAccounts,
} from '@codex/database/schema';
import { and, asc, desc, eq, gt, isNull, lte, or } from 'drizzle-orm';

/** A client, or the transaction it is asked in. */
type Reader = Pick<DatabaseClient, 'select'>;
type StripeConnectAccount = typeof stripeConnectAccounts.$inferSelect;

export interface OrganisationPayee {
  /** The owner at `at` — every organisation-side slice is paid to this user. */
  userId: string;
  /** That user's Connect account; undefined until they onboard. */
  account: StripeConnectAccount | undefined;
}

/** The subset of `ObservabilityClient` the fallbacks log through. */
interface PayeeLogger {
  warn(message: string, metadata?: Record<string, unknown>): void;
}

export async function resolveOrganisationPayee(
  db: Reader,
  orgId: string,
  at: Date = new Date(),
  log?: PayeeLogger
): Promise<OrganisationPayee | undefined> {
  const userId = await resolveOwnerAt(db, orgId, at, log);
  if (!userId) return undefined;

  const [account] = await db
    .select()
    .from(stripeConnectAccounts)
    .where(eq(stripeConnectAccounts.userId, userId))
    .limit(1);

  return { userId, account };
}

async function resolveOwnerAt(
  db: Reader,
  orgId: string,
  at: Date,
  log: PayeeLogger | undefined
): Promise<string | undefined> {
  const [covering] = await db
    .select({ userId: organizationOwnershipPeriods.userId })
    .from(organizationOwnershipPeriods)
    .where(
      and(
        eq(organizationOwnershipPeriods.organizationId, orgId),
        lte(organizationOwnershipPeriods.startedAt, at),
        or(
          isNull(organizationOwnershipPeriods.endedAt),
          gt(organizationOwnershipPeriods.endedAt, at)
        )
      )
    )
    // Periods never overlap (each transfer closes one and opens the next at
    // the same instant), so at most one row matches; the order only makes a
    // corrupted overlap resolve deterministically, to the later owner.
    .orderBy(desc(organizationOwnershipPeriods.startedAt))
    .limit(1);
  if (covering) return covering.userId;

  const [next] = await db
    .select({ userId: organizationOwnershipPeriods.userId })
    .from(organizationOwnershipPeriods)
    .where(
      and(
        eq(organizationOwnershipPeriods.organizationId, orgId),
        gt(organizationOwnershipPeriods.startedAt, at)
      )
    )
    .orderBy(asc(organizationOwnershipPeriods.startedAt))
    .limit(1);
  if (next) {
    log?.warn('No owner at the sale time; paying the next owner', {
      organizationId: orgId,
      at: at.toISOString(),
    });
    return next.userId;
  }

  const [anyPeriod] = await db
    .select({ id: organizationOwnershipPeriods.id })
    .from(organizationOwnershipPeriods)
    .where(eq(organizationOwnershipPeriods.organizationId, orgId))
    .limit(1);
  if (anyPeriod) {
    log?.warn('No owner at the sale time and none since; holding it', {
      organizationId: orgId,
      at: at.toISOString(),
    });
    return undefined;
  }

  const [owner] = await db
    .select({ userId: organizationMemberships.userId })
    .from(organizationMemberships)
    .where(
      and(
        eq(organizationMemberships.organizationId, orgId),
        eq(organizationMemberships.role, 'owner'),
        // An inactive row is never paid on this path. (0097 demoted removed
        // owners to 'member'; the filter still guards any row that slips by.)
        eq(organizationMemberships.status, 'active')
      )
    )
    .limit(1);
  if (owner) {
    log?.warn(
      'Organisation has no ownership periods; paying the active owner',
      {
        organizationId: orgId,
      }
    );
  }
  return owner?.userId;
}
