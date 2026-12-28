/**
 * What somebody holds in this space, as the pricing page shows it, for either
 * look: their plan, its billing, how it stands, and a move that waits. And the
 * three things that put a plan right again: Reactivate, Resume, and Update
 * payment.
 *
 * It is state and not derived from the page's data, because Reactivate, Resume
 * and a change of plan flip it before the server has answered.
 */
import { untrack } from 'svelte';
import { invalidateAll } from '$app/navigation';
import { paysNow } from '$lib/membership/plan';
import { type NotDone, wasAnswered } from '$lib/membership/unconfirmed';
import { logger } from '$lib/observability';
import { openBillingPortal } from '$lib/remote/account.remote';
import {
  reactivateSubscription,
  resumeSubscription,
} from '$lib/remote/subscription.remote';
import {
  getEffectiveStatus,
  type SubscriptionStatus,
} from '$lib/subscription/status';
import type {
  CurrentSubscription,
  PendingTierChange,
  SubscriptionTier,
} from '$lib/types';
import { scheduledElsewhereLine } from '$lib/utils/scheduled-elsewhere';
import * as m from '$paraglide/messages';
import { type BillingInterval, withoutPlan } from './offer';
import { failureOf } from './refusal';
import { tellTheRest } from './tell-the-rest';

/** The page's own read of it: what it answered, and whether it did. */
export type SubscriptionEnvelope = {
  data: {
    tierId?: string;
    tier?: { name?: string } | null;
    status?: SubscriptionStatus | string;
    cancelAtPeriodEnd?: boolean;
    currentPeriodEnd?: string | Date;
    billingInterval?: 'month' | 'year' | string;
    /** What each period bills, and what it billed until a cheaper plan was chosen (`paysNow`). */
    amountCents?: number;
    heldAmountCents?: number | null;
    /** A move to a cheaper plan waiting for the renewal (Codex-2hxff.16). */
    pendingTierChange?: PendingTierChange | null;
    /** Set while a payment dispute on it is open: the server refuses any change (Codex-2hxff.60). */
    disputedAt?: string | Date | null;
  } | null;
  loadError: boolean;
};

/**
 * Normalise one server envelope into the flat local state shape. Shared by
 * the initial seed and the re-sync effect so the two can never drift.
 */
function readSubscription(envelope: SubscriptionEnvelope | undefined) {
  const sub = envelope?.data ?? null;
  const rawStatus = (sub?.status as SubscriptionStatus | undefined) ?? null;
  const periodEnd = sub?.currentPeriodEnd;
  const interval = sub?.billingInterval;
  return {
    loadError: envelope?.loadError ?? false,
    tierId: sub?.tierId ?? null,
    tierName: sub?.tier?.name ?? null,
    status: (rawStatus ?? (sub ? 'active' : null)) as SubscriptionStatus | null,
    cancelAtPeriodEnd: sub?.cancelAtPeriodEnd ?? false,
    periodEnd:
      periodEnd instanceof Date ? periodEnd.toISOString() : (periodEnd ?? null),
    billingInterval: (interval === 'month' || interval === 'year'
      ? interval
      : null) as BillingInterval | null,
    paysCents:
      typeof sub?.amountCents === 'number'
        ? paysNow({ ...sub, amountCents: sub.amountCents })
        : null,
    pendingMove: sub?.pendingTierChange ?? null,
    disputed: !!sub?.disputedAt,
  };
}

/** What a refusal says of itself: the server's own words, as shown until now. */
const messageOf = (result: object): string =>
  'message' in result && typeof result.message === 'string'
    ? result.message
    : '';

export interface StandingDeps {
  /** The page's read, followed as its load runs again. */
  read: () => SubscriptionEnvelope | undefined;
  tiers: () => readonly SubscriptionTier[];
  orgId: () => string;
  /** The page's own address: the card's own page comes back to it. */
  at: () => Pick<URL, 'origin' | 'pathname' | 'searchParams'>;
}

export type Standing = ReturnType<typeof createStanding>;

/** Call it while the page is made. */
export function createStanding(deps: StandingDeps) {
  // `untrack` because this reads the INITIAL payload only, deliberately: it
  // seeds MUTABLE state, and re-seeding on a fresh payload is the job of the
  // identity-guarded effect below.
  const seed = untrack(() => readSubscription(deps.read()));
  let tierId = $state<string | null>(seed.tierId);
  let status = $state<SubscriptionStatus | null>(seed.status);
  let cancelAtPeriodEnd = $state(seed.cancelAtPeriodEnd);
  let periodEnd = $state<string | null>(seed.periodEnd);
  let billingInterval = $state<BillingInterval | null>(seed.billingInterval);
  let paysCents = $state<number | null>(seed.paysCents);
  let tierName = $state<string | null>(seed.tierName);
  // A move to a cheaper plan that waits for the renewal (Codex-2hxff.16).
  // The member keeps `tierId`, and its access, until then.
  let pendingMove = $state<PendingTierChange | null>(seed.pendingMove);
  let disputed = $state(seed.disputed);
  // True when we don't know the user's subscription state because the API
  // errored. While set, Subscribe refuses: previously the catch() swallowed
  // the error and a subscribed user saw "Subscribe", clicked it, and hit
  // AlreadySubscribedError.
  let loadError = $state(seed.loadError);

  let reactivating = $state(false);
  let reactivateError = $state('');
  let resuming = $state(false);
  let resumeError = $state('');
  let openingPayment = $state(false);

  // Re-sync when a genuinely NEW server payload arrives — an `invalidateAll()`
  // after TIER_NOT_FOUND, or a client-side navigation back to this route.
  // Identity-guarded and `untrack`ed so a re-run against the SAME payload
  // cannot clobber the optimistic flips; without the guard, a reactivate
  // would visibly snap back to "cancelling" on the next flush.
  let synced = untrack(() => deps.read());
  $effect(() => {
    const envelope = deps.read();
    untrack(() => {
      if (envelope === synced) return;
      synced = envelope;
      apply(readSubscription(envelope));
    });
  });

  /**
   * Show a subscription as the server sent it: a fresh page payload, or the
   * row a command answered with (Keep and change-tier return it, and this
   * page's own load doesn't re-run on their invalidations).
   */
  function apply(next: ReturnType<typeof readSubscription>) {
    loadError = next.loadError;
    tierId = next.tierId;
    tierName = next.tierName;
    status = next.status;
    cancelAtPeriodEnd = next.cancelAtPeriodEnd;
    periodEnd = next.periodEnd;
    billingInterval = next.billingInterval;
    paysCents = next.paysCents;
    pendingMove = next.pendingMove;
    disputed = next.disputed;
  }

  // Derived effective state per the UX matrix — a pure function
  // (`$lib/subscription/status`), tested without rendering the page.
  const effective = $derived<SubscriptionStatus | null>(
    getEffectiveStatus({ currentTierId: tierId, status, cancelAtPeriodEnd })
  );
  const moveShown = $derived(effective === 'active' ? pendingMove : null);
  const planName = $derived(
    deps.tiers().find((tier) => tier.id === tierId)?.name ?? tierName ?? ''
  );

  /**
   * Nobody answered, so it may be done all the same (`keep.svelte` says why):
   * the page reads its plan again, and what is said is that it could not be
   * confirmed. Never the error's own words.
   */
  async function unconfirmed(
    what: string,
    why: Error | NotDone
  ): Promise<string> {
    const said = (e: unknown) => (e instanceof Error ? e.message : String(e));
    logger.warn(
      `pricing: ${what} got no answer`,
      why instanceof Error
        ? { error: why.message }
        : { code: why.code, status: why.status }
    );
    try {
      await invalidateAll();
      return m.pricing_refusal_change_unconfirmed();
    } catch (refreshError) {
      logger.warn(`pricing: re-reading the plan after ${what} failed`, {
        error: said(refreshError),
      });
      return m.pricing_refusal_change_unconfirmed_reload();
    }
  }

  /**
   * Take up again a plan that was set to end. Flipped at once and put back if
   * it is refused. Echo guard: an early return if it is active already, so a
   * second press asks nothing.
   */
  async function reactivate() {
    if (reactivating) return;
    if (effective === 'active') return; // echo guard

    const previousStatus = status;
    const previousCancelAtPeriodEnd = cancelAtPeriodEnd;

    reactivating = true;
    reactivateError = '';

    // Optimistic flip — only mutate if different (echo-safe).
    if (status !== 'active') status = 'active';
    if (cancelAtPeriodEnd) cancelAtPeriodEnd = false;

    try {
      const result = await reactivateSubscription({
        organizationId: deps.orgId(),
      });
      if (!result.success) {
        status = previousStatus;
        cancelAtPeriodEnd = previousCancelAtPeriodEnd;
        const failure = failureOf(result);
        reactivateError = wasAnswered(failure)
          ? (scheduledElsewhereLine(failure) ??
            (messageOf(result) || 'Failed to reactivate subscription'))
          : await unconfirmed('reactivate', failure);
        return;
      }
      await tellTheRest();
    } catch (err) {
      // Rollback
      status = previousStatus;
      cancelAtPeriodEnd = previousCancelAtPeriodEnd;
      reactivateError = await unconfirmed('reactivate', err as Error);
    } finally {
      reactivating = false;
    }
  }

  /** Resume a PAUSED plan (Codex-7h4vo), the same way: flip, echo guard, put back. */
  async function resume() {
    if (resuming) return;
    if (effective === 'active') return; // echo guard

    const previousStatus = status;

    resuming = true;
    resumeError = '';

    // Optimistic flip — paused → active. Only mutate if different (echo-safe).
    if (status !== 'active') status = 'active';

    try {
      const result = await resumeSubscription({ organizationId: deps.orgId() });
      if (!result.success) {
        status = previousStatus;
        const failure = failureOf(result);
        resumeError = wasAnswered(failure)
          ? messageOf(result) || 'Failed to resume subscription'
          : await unconfirmed('resume', failure);
        return;
      }
      await tellTheRest();
    } catch (err) {
      // Rollback
      status = previousStatus;
      resumeError = await unconfirmed('resume', err as Error);
    } finally {
      resuming = false;
    }
  }

  /** To the card's own page; where there is none, to the account's plans. */
  async function updatePayment() {
    if (openingPayment) return;
    openingPayment = true;
    try {
      // Never with a plan in it: that would start a checkout as they come back.
      const at = deps.at();
      const result = await openBillingPortal({
        returnUrl: `${at.origin}${withoutPlan(at)}`,
      });
      if (result?.url) {
        window.location.href = result.url;
        return;
      }
      // No portal available — fall through to account subscriptions page.
      window.location.href = '/account/subscriptions';
    } catch {
      window.location.href = '/account/subscriptions';
    } finally {
      openingPayment = false;
    }
  }

  return {
    get tierId() {
      return tierId;
    },
    get billingInterval() {
      return billingInterval;
    },
    /** What they pay each time, by `billingInterval`: theirs, which need not be the plan's price today. Null when it is not known. */
    get paysCents() {
      return paysCents;
    },
    get periodEnd() {
      return periodEnd;
    },
    /** What they hold could not be read. */
    get loadError() {
      return loadError;
    },
    /** A payment for it is being looked into: nothing about it can be changed until that is settled. */
    get disputed() {
      return disputed;
    },
    /** How it stands: active, set to end, unpaid, paused. Null with no plan. */
    get effective() {
      return effective;
    },
    /** The plan they are on, by name, for "You keep Pro until…". */
    get planName() {
      return planName;
    },
    /** A move that waits, however the plan stands. */
    get pendingMove() {
      return pendingMove;
    },
    /**
     * The waiting move as this page shows it: on an active plan only. Set to
     * cancel, the "Plan ends" state takes over the cards (the move survives a
     * cancel, T4, and the account page says so); a payment problem has its
     * own state.
     */
    get moveShown() {
      return moveShown;
    },
    get reactivating() {
      return reactivating;
    },
    get reactivateError() {
      return reactivateError;
    },
    get resuming() {
      return resuming;
    },
    get resumeError() {
      return resumeError;
    },
    get openingPayment() {
      return openingPayment;
    },
    reactivate,
    resume,
    updatePayment,
    /** The row a command answered with. */
    take(sub: CurrentSubscription | null) {
      if (sub) apply(readSubscription({ data: sub, loadError: false }));
    },
    /**
     * A change of plan shown before it is answered: both the plan and its
     * billing may move in one. Null leaves either as it is. What they pay goes
     * with them, and is not known where the change does not say. Gives how to
     * put them back.
     */
    flip(next: {
      tierId: string | null;
      billingInterval: BillingInterval | null;
      paysCents?: number;
    }): () => void {
      const was = { tierId, billingInterval, paysCents };
      if (next.tierId !== null) tierId = next.tierId;
      if (next.billingInterval !== null) billingInterval = next.billingInterval;
      if (next.tierId !== null || next.billingInterval !== null) {
        paysCents = next.paysCents ?? null;
      }
      return () => {
        tierId = was.tierId;
        billingInterval = was.billingInterval;
        paysCents = was.paysCents;
      };
    },
    /** A change that starts now replaces any that waited (a same-price switch, Q4). */
    moveReplaced() {
      pendingMove = null;
    },
  };
}
