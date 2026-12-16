/**
 * Subscription Collection
 *
 * TanStack DB collection for user's subscription status per org.
 * localStorage-backed for local-first persistence.
 *
 * Keyed by organizationId — a user visiting 3 orgs gets 3 entries.
 * Bounded naturally (users don't visit thousands of orgs).
 * clearClientState() on logout wipes everything.
 *
 * Cross-device sync via version manifest:
 *   Stripe webhook bumps version key → tab return detects stale →
 *   loadSubscriptionFromServer(orgId) → localStorage updated → badges re-render.
 */
import { createCollection, localStorageCollectionOptions } from '@tanstack/db';
import { browser } from '$app/environment';
import { registerUserScopedReset } from '$lib/client/user-scoped-state';
import { logger } from '$lib/observability';
import { purgeLocalCollection } from './purge-collection';

export interface SubscriptionItem {
  /** The org this subscription belongs to — collection key */
  organizationId: string;
  /**
   * Org slug for subscription-to-library joins.
   *
   * Library items only expose `organizationSlug` (not `organizationId`),
   * so slug is the join key used by library surfaces to resolve a card's
   * underlying subscription status. Optional for backwards-compatibility
   * with entries written before Codex-k7ppt landed — callers should treat
   * `undefined` as "slug unknown, skip this entry when joining by slug".
   */
  organizationSlug?: string;
  /** Tier details for badge computation */
  tier: {
    id: string;
    name: string;
    sortOrder: number;
  };
  /**
   * Subscription lifecycle state — full backend enum so access-gate logic
   * can match what the server actually stores. Collapsing this to just
   * active/cancelling silently dropped paused/cancelled/incomplete from
   * downstream consumers (previously identified as U1/U8 in the audit).
   */
  status:
    | 'active'
    | 'cancelling'
    | 'past_due'
    | 'paused'
    | 'cancelled'
    | 'incomplete';
  /** When the current billing period ends */
  currentPeriodEnd: string;
  /** Whether cancellation is scheduled */
  cancelAtPeriodEnd: boolean;
  /**
   * A move to a cheaper plan waiting for the renewal (Codex-2hxff.16), for
   * the paywall's "You're moving to Basic on 12 November". `tier` stays the
   * plan they are on until then. Absent on an entry written before this
   * field existed: read as nothing waiting until the next refetch (data
   * design §8), so the widening needs no storage key bump.
   */
  pendingTierChange?: {
    tierId: string;
    tierName: string;
    /** ISO: the renewal the move lands on. */
    effectiveAt: string;
  } | null;
}

/**
 * Narrow the arbitrary server-side status string into the client enum.
 * Unknown values default to 'active' so we don't drop the entry entirely.
 * The `cancelAtPeriodEnd` flag shadows 'active' into 'cancelling' so the
 * collection matches backend semantics (Stripe reports 'active' for the
 * remainder of the paid period after cancellation).
 */
function normaliseSubscriptionStatus(
  status: string,
  cancelAtPeriodEnd: boolean
): SubscriptionItem['status'] {
  if (status === 'active') {
    return cancelAtPeriodEnd ? 'cancelling' : 'active';
  }
  if (
    status === 'cancelling' ||
    status === 'past_due' ||
    status === 'paused' ||
    status === 'cancelled' ||
    status === 'incomplete'
  ) {
    return status;
  }
  return 'active';
}

export const subscriptionCollection = browser
  ? createCollection<SubscriptionItem, string>(
      localStorageCollectionOptions({
        storageKey: 'codex-subscription',
        getKey: (item) => item.organizationId,
      })
    )
  : undefined;

// Codex-1g5lh.17 — THIS user's per-org subscription state. `clearUserScopedState()`
// removes the localStorage key; this drops the in-memory rows, which is
// what readers actually consult. See collections/purge-collection.ts.
registerUserScopedReset(() => purgeLocalCollection(subscriptionCollection));

/**
 * THIS user's course plans at one org, for the payment dot (Codex-4mxee.10.7,
 * home-you U2): "a plan at this org is past due" is the membership's status
 * above OR any of these. Beside the membership's collection, not in it: an
 * entry there needs a tier, and course plans are held with or without a
 * membership. Filled by the same refresh, so no page pays a read for the dot;
 * a course plan's webhook bumps the same version key. An org with none holds
 * an empty list, so "known: none" is told apart from "never read".
 */
export interface OrgCoursePlansItem {
  /** The org these plans' courses belong to — collection key. */
  organizationId: string;
  plans: Array<{ id: string; status: string; title: string }>;
}

export const orgCoursePlansCollection = browser
  ? createCollection<OrgCoursePlansItem, string>(
      localStorageCollectionOptions({
        storageKey: 'codex-org-course-plans',
        getKey: (item) => item.organizationId,
      })
    )
  : undefined;

registerUserScopedReset(() => purgeLocalCollection(orgCoursePlansCollection));

/**
 * Fetch subscription from server and reconcile with localStorage.
 * Called on version staleness detection (cross-device sync)
 * and on first hydration from SSR data.
 *
 * @param orgId - Organisation ID (collection key)
 * @param orgSlug - Optional org slug; stored alongside so library surfaces
 *   can join by slug (library items only carry `organizationSlug`). Passing
 *   the slug preserves it across reconciliation. If omitted, any existing
 *   slug on the stored entry is preserved.
 */
export async function loadSubscriptionFromServer(
  orgId: string,
  orgSlug?: string
): Promise<void> {
  if (!subscriptionCollection) return;
  let remote: typeof import('$lib/remote/subscription.remote');
  try {
    remote = await import('$lib/remote/subscription.remote');
  } catch (error) {
    logger.error('Failed to refresh subscription from server', {
      orgId,
      error: error instanceof Error ? error.message : String(error),
    });
    return;
  }
  // Apart, so a failed course-plan read never costs the membership's entry.
  await Promise.all([
    loadMembership(remote.getCurrentSubscription, orgId, orgSlug),
    loadOrgCoursePlans(remote.getOrgCoursePlanStatuses, orgId),
  ]);
}

/** The membership's entry, as this refresh has always written it. */
async function loadMembership(
  getCurrentSubscription: typeof import('$lib/remote/subscription.remote')['getCurrentSubscription'],
  orgId: string,
  orgSlug?: string
): Promise<void> {
  if (!subscriptionCollection) return;
  try {
    const sub = await getCurrentSubscription(orgId);

    if (sub?.tier) {
      // `currentPeriodEnd` arrives as an ISO string over the JSON wire — the
      // `CurrentSubscription` type now reflects that via `DateAsString<…>`,
      // so no instanceof guard is needed here. Stored as-is.
      const periodEnd = sub.currentPeriodEnd;
      // Preserve a previously-stored slug if this caller didn't supply one.
      const existingSlug =
        subscriptionCollection.state.get(orgId)?.organizationSlug;
      const item: SubscriptionItem = {
        organizationId: orgId,
        ...(orgSlug || existingSlug
          ? { organizationSlug: orgSlug ?? existingSlug }
          : {}),
        tier: sub.tier,
        // Pass server status through faithfully — the previous narrow
        // 'active'/'cancelling' collapse silently dropped paused, past_due,
        // cancelled, and incomplete, breaking consumers that need to
        // render the right UI branch for each state.
        status: normaliseSubscriptionStatus(sub.status, sub.cancelAtPeriodEnd),
        currentPeriodEnd: periodEnd,
        cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
        pendingTierChange: sub.pendingTierChange
          ? {
              tierId: sub.pendingTierChange.tierId,
              tierName: sub.pendingTierChange.tierName,
              effectiveAt: sub.pendingTierChange.effectiveAt,
            }
          : null,
      };
      if (subscriptionCollection.state.has(orgId)) {
        subscriptionCollection.update(orgId, () => item);
      } else {
        subscriptionCollection.insert(item);
      }
    } else {
      // No subscription — remove if it existed (cancelled, expired)
      if (subscriptionCollection.state.has(orgId)) {
        subscriptionCollection.delete(orgId);
      }
    }
  } catch (error) {
    logger.error('Failed to refresh subscription from server', {
      orgId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * The org's course plans' statuses, as the payment dot reads them. A failed
 * read keeps what is stored, as the membership's does.
 */
async function loadOrgCoursePlans(
  getOrgCoursePlanStatuses: typeof import('$lib/remote/subscription.remote')['getOrgCoursePlanStatuses'],
  orgId: string
): Promise<void> {
  if (!orgCoursePlansCollection) return;
  try {
    const item: OrgCoursePlansItem = {
      organizationId: orgId,
      plans: await getOrgCoursePlanStatuses(orgId),
    };
    if (orgCoursePlansCollection.state.has(orgId)) {
      orgCoursePlansCollection.update(orgId, () => item);
    } else {
      orgCoursePlansCollection.insert(item);
    }
  } catch (error) {
    logger.error('Failed to refresh course plans from server', {
      orgId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
