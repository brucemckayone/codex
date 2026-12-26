/**
 * Where one plan stands for the person looking, and the one thing they can do
 * about it, for either look (Codex-7b6tp, Codex-2hxff.16). Pure: from what
 * they hold, what waits, and the billing the prices are shown by.
 */
import type { PendingTierChange, SubscriptionTier } from '$lib/types';
import { type BillingInterval, tierPrice } from './offer';
import type { Standing } from './standing.svelte';

export type PlanAct =
  /** Nobody's plan yet: join. */
  | { kind: 'subscribe' }
  /** Theirs, on this billing: nothing to do. */
  | { kind: 'current' }
  /** Theirs, on the other billing. */
  | { kind: 'switch-interval' }
  /** Theirs, and set to cancel, or a payment failed, or paused. */
  | { kind: 'reactivate' }
  | { kind: 'update-payment' }
  | { kind: 'resume' }
  /** Already chosen, and it starts later: the notice offers to keep. */
  | { kind: 'moving' }
  /** Another plan: by its price on this billing against theirs. */
  | { kind: 'switch'; way: 'up' | 'down' | 'same' }
  /**
   * Another plan while theirs is set to cancel (Q2): picking one never
   * reactivates it, so it waits for Reactivate.
   */
  | { kind: 'reactivate-first' }
  /**
   * Another plan while theirs is paused or its payment failed: that is put
   * right first, on its own card.
   */
  | { kind: 'blocked' };

export interface PlanState {
  /** It is the plan they hold. */
  current: boolean;
  /** The one word it wears; null for a plan that is nothing to them. */
  label: 'moving' | 'cancelling' | 'past_due' | 'paused' | 'active' | null;
  /** The move that waits, when it is to this plan on this billing. */
  move: PendingTierChange | null;
  act: PlanAct;
  /** Manage plan stands beside it. */
  manage: boolean;
}

export function planState(
  tier: SubscriptionTier,
  tiers: readonly SubscriptionTier[],
  held: Pick<
    Standing,
    'tierId' | 'effective' | 'billingInterval' | 'moveShown'
  >,
  interval: BillingInterval
): PlanState {
  const current = held.tierId === tier.id;
  const waiting = held.moveShown;
  const move =
    waiting?.tierId === tier.id && waiting.billingInterval === interval
      ? waiting
      : null;
  const act = current
    ? onTheirs(held, interval, move)
    : onAnother(tier, tiers, held, interval, move);

  return {
    current,
    // On the plan they're on, billing alone can wait: that is said in place
    // of "Current plan" (E1).
    label: move ? 'moving' : current ? held.effective : null,
    move,
    act,
    manage: current || act.kind === 'blocked',
  };
}

function onTheirs(
  held: Pick<Standing, 'effective' | 'billingInterval'>,
  interval: BillingInterval,
  move: PendingTierChange | null
): PlanAct {
  switch (held.effective) {
    case 'cancelling':
      return { kind: 'reactivate' };
    case 'past_due':
      return { kind: 'update-payment' };
    case 'paused':
      return { kind: 'resume' };
  }
  if (move) return { kind: 'moving' };
  // Their billing may not have been read: nothing is offered on a guess.
  return held.billingInterval !== null && held.billingInterval !== interval
    ? { kind: 'switch-interval' }
    : { kind: 'current' };
}

function onAnother(
  tier: SubscriptionTier,
  tiers: readonly SubscriptionTier[],
  held: Pick<Standing, 'tierId' | 'effective'>,
  interval: BillingInterval,
  move: PendingTierChange | null
): PlanAct {
  if (move) return { kind: 'moving' };
  if (!held.tierId) return { kind: 'subscribe' };
  if (held.effective === 'cancelling') return { kind: 'reactivate-first' };
  if (held.effective !== 'active') return { kind: 'blocked' };
  // Theirs may no longer be sold: then neither up nor down can be said.
  const theirs = tiers.find((one) => one.id === held.tierId);
  const more = theirs
    ? tierPrice(tier, interval) - tierPrice(theirs, interval)
    : 0;
  return { kind: 'switch', way: more > 0 ? 'up' : more < 0 ? 'down' : 'same' };
}
