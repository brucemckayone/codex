/**
 * Back from paying for a membership, for either look: which state the page is
 * in, when it asks again, and what it refreshes once it stands. Each look
 * draws the states; none works one out again.
 *
 *   duplicate    a second one to this space, being refunded (Codex-o4jvw):
 *                `kept` is the plan they keep, and `otherTierName` the one
 *                they paid for, where it was another (Change plan has it)
 *   complete     our record of it is there
 *   confirming   not there yet, and asking
 *   expired      not finished in time: nothing was taken
 *   error        the read failed in a way asking again will not change
 *   late         Stripe says paid, and the checks ran out: Check again
 *   almost       no answer, and the checks ran out: Check again
 *
 * The checks are capped (`CappedChecks`; owner decision 2026-10-26, "Capped,
 * then a button"): about six in the first minute, only while the tab is seen.
 * A read that failed for now counts as still waiting, never as an error.
 *
 * Call it as the component is made: it holds effects.
 */
import type { SubscriptionCheckoutVerifyResult } from '@codex/subscription';
import { invalidate } from '$app/navigation';
import {
  invalidateCollection,
  loadSubscriptionFromServer,
} from '$lib/collections';
import { CappedChecks } from '$lib/utils/capped-checks.svelte';
import { readAgainOnceTheirs } from './what-they-hold.svelte';

/** What the load brought, and brings again at every check. */
export interface MemberArrivalGiven {
  /** Null where the read failed. */
  verification: SubscriptionCheckoutVerifyResult | null;
  /** It failed in a way asking again will not change (a 4xx). */
  verifyFailed: boolean;
}

export type MemberView =
  | 'duplicate'
  | 'complete'
  | 'confirming'
  | 'expired'
  | 'error'
  | 'late'
  | 'almost';

export function memberArrival(given: () => MemberArrivalGiven) {
  const verification = $derived(given().verification);
  const subscription = $derived(verification?.subscription);
  const kept = $derived(subscription?.duplicateOf);
  const complete = $derived(
    verification?.sessionStatus === 'complete' && !!subscription
  );
  const expired = $derived(verification?.sessionStatus === 'expired');

  const waiting = $derived(!complete && !expired && !given().verifyFailed);
  const checks = new CappedChecks(() => invalidate('subscription:verify'));

  $effect(() => {
    if (!waiting) return;
    return checks.start();
  });

  const view = $derived.by((): MemberView => {
    if (kept) return 'duplicate';
    if (complete) return 'complete';
    if (waiting && !checks.exhausted) return 'confirming';
    if (expired) return 'expired';
    if (given().verifyFailed) return 'error';
    return verification?.sessionStatus === 'complete' ? 'late' : 'almost';
  });

  // Once, when it lands (WEB-04): a first membership is in no collection yet,
  // so its space's is loaded by id; the library gains what the plan opens. A
  // duplicate changes neither.
  let refreshed = false;
  $effect(() => {
    if (!complete || !subscription || kept || refreshed) return;
    refreshed = true;
    void loadSubscriptionFromServer(
      subscription.organizationId,
      subscription.organizationSlug
    );
    void invalidateCollection('library');
  });
  readAgainOnceTheirs(() => view === 'complete');

  return {
    get view() {
      return view;
    },
    /** Our record of it, once there is one. */
    get subscription() {
      return subscription;
    },
    /** The one they keep, where this is a second. */
    get kept() {
      return kept;
    },
    /** They paid for another plan than the one they keep: its name. */
    get otherTierName() {
      return kept && subscription && kept.tierId !== subscription.tierId
        ? subscription.tierName
        : null;
    },
    get checking() {
      return checks.checking;
    },
    /** Check again: one ask a press, and none while one is out. */
    checkAgain() {
      void checks.checkOnce();
    },
  };
}
