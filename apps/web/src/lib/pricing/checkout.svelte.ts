/**
 * Joining a plan from the pricing page, for either look: sign in first and
 * come back to the same plan, or go to Stripe's checkout; and a refusal, kept
 * to be said where the look says it, with Try again where that can work.
 */
import { tick } from 'svelte';
import { invalidateAll } from '$app/navigation';
import { createSubscriptionCheckoutSession } from '$lib/remote/subscription.remote';
import type { SubscriptionTier } from '$lib/types';
import { type BillingInterval, signInToSubscribe } from './offer';
import {
  describeRefusal,
  failureOf,
  type Refusal,
  standingUnknown,
} from './refusal';
import type { Standing } from './standing.svelte';

export interface CheckoutNeeds {
  standing: Pick<Standing, 'loadError'>;
  tiers: () => readonly SubscriptionTier[];
  org: () => { id: string; name: string };
  interval: () => BillingInterval;
  signedIn: () => boolean;
  /** This page's own address, to come back to. */
  at: () => Pick<URL, 'pathname' | 'searchParams'>;
  /**
   * A refusal is drawn: bring it into view. Join may have been pressed far
   * down the page, where nobody would see it.
   */
  refused: () => void;
  /** Leave for another address (a full load: Stripe, or signing in). */
  leave?: (to: string) => void;
}

/** After this many failures of one plan, other ways out are offered too. */
const TIMES_BEFORE_HELP = 3;

/** Call it while the page is made. */
export function createCheckout(needs: CheckoutNeeds) {
  const leave =
    needs.leave ??
    ((to: string) => {
      window.location.href = to;
    });

  /** The plan a checkout is being opened for. */
  let opening = $state<string | null>(null);
  let refusal = $state<Refusal | null>(null);
  /** The plan last tried, for Try again without going back to the cards. */
  let lastTried = $state<string | null>(null);
  let failures = $state(0);

  // Back from Stripe, the browser may give them this page as they left it, with
  // the button still on its way there. Nothing else runs again then.
  $effect(() => {
    const back = ({ persisted }: PageTransitionEvent) => {
      if (persisted) opening = null;
    };
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  });

  const ask = async (tier: SubscriptionTier) =>
    createSubscriptionCheckoutSession({
      tierId: tier.id,
      billingInterval: needs.interval(),
      organizationId: needs.org().id,
    });

  async function subscribe(tier: SubscriptionTier) {
    if (!needs.signedIn()) {
      leave(signInToSubscribe(needs.at(), tier.id, needs.interval()));
      return;
    }

    // If what they hold was never read, whether they already have a plan
    // can't be told: refuse the press rather than race into an
    // AlreadySubscribedError on the checkout worker.
    if (needs.standing.loadError) {
      refusal = standingUnknown();
      return;
    }

    // Another plan starts the count afresh, so the help doesn't linger.
    if (lastTried !== tier.id) failures = 0;
    lastTried = tier.id;
    opening = tier.id;
    refusal = null;
    // Null when no answer came: the line dropped, or our server is out. That is
    // a failure like another, and opening a checkout charges nothing, so it can
    // be tried again.
    const result = await ask(tier).catch(() => null);
    if (!result?.success) {
      failures += 1;
      refusal = describeRefusal(
        result ? failureOf(result) : {},
        'checkout',
        needs.org().name
      );
      opening = null;
      if (refusal.refreshPlans) invalidateAll();
      await tick();
      needs.refused();
      return;
    }
    failures = 0;
    leave(result.sessionUrl);
  }

  const byId = (id: string | null) =>
    needs.tiers().find((tier) => tier.id === id);

  return {
    get opening() {
      return opening;
    },
    get refusal() {
      return refusal;
    },
    /** Try again can work, and there is a plan to try. */
    get retryable() {
      return refusal?.retryable === true && lastTried !== null;
    },
    /** It keeps failing: say what else may help. */
    get needsHelp() {
      return refusal?.failed === true && failures >= TIMES_BEFORE_HELP;
    },
    subscribe,
    retry() {
      const tier = byId(lastTried);
      if (tier) subscribe(tier);
    },
    /**
     * Back from signing in, with the plan they had pressed in the address:
     * the checkout opens by itself. For somebody still signed out, or a plan
     * no longer sold, nothing happens.
     */
    comeBack(tierId: string | null) {
      const tier = byId(tierId);
      if (tier && needs.signedIn()) subscribe(tier);
    },
    dismiss() {
      refusal = null;
      failures = 0;
    },
  };
}
