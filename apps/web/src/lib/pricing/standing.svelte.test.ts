/**
 * What somebody holds, as the pricing page shows it: seeded once, followed as
 * the page reads again, flipped before the server answers and put back when it
 * refuses. Reactivate, Resume and Update payment each work, and each refuse.
 */
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({
  reactivateSubscription: vi.fn(),
  resumeSubscription: vi.fn(),
  openBillingPortal: vi.fn(),
  invalidate: vi.fn(async () => {}),
  invalidateAll: vi.fn(async () => {}),
  invalidateCollection: vi.fn(async () => {}),
}));
vi.mock('$lib/remote/subscription.remote', () => ({
  reactivateSubscription: server.reactivateSubscription,
  resumeSubscription: server.resumeSubscription,
}));
vi.mock('$lib/remote/account.remote', () => ({
  openBillingPortal: server.openBillingPortal,
}));
vi.mock('$app/navigation', () => ({
  invalidate: server.invalidate,
  invalidateAll: server.invalidateAll,
}));
vi.mock('$lib/collections', () => ({
  invalidateCollection: server.invalidateCollection,
}));

import type { SubscriptionTier } from '$lib/types';
import * as m from '$paraglide/messages';
import {
  createStanding,
  type Standing,
  type SubscriptionEnvelope,
} from './standing.svelte';

const ORG = 'org-1';
const TIERS = [{ id: 'pro', name: 'Pro' }] as SubscriptionTier[];
const held = (
  more: Partial<NonNullable<SubscriptionEnvelope['data']>> = {}
): SubscriptionEnvelope => ({
  loadError: false,
  data: {
    tierId: 'pro',
    tier: { name: 'Pro, as it was' },
    status: 'active',
    cancelAtPeriodEnd: false,
    currentPeriodEnd: '2027-01-12T00:00:00.000Z',
    billingInterval: 'month',
    pendingTierChange: null,
    ...more,
  },
});
const ENDING = held({ cancelAtPeriodEnd: true });
const PAUSED = held({ status: 'paused' });

let envelope = $state.raw<SubscriptionEnvelope | undefined>();
let standing: Standing;
let stop: () => void = () => {};

let address = 'http://space.test/pricing';
function open(first: SubscriptionEnvelope | undefined) {
  envelope = first;
  stop = $effect.root(() => {
    standing = createStanding({
      read: () => envelope,
      tiers: () => TIERS,
      orgId: () => ORG,
      at: () => new URL(address),
    });
  });
  flushSync();
}

/** Pending until it is told how it went. */
function answerLater() {
  let settle: (answer: unknown) => void = () => {};
  const answer = new Promise((done) => {
    settle = done;
  });
  return { answer, settle };
}

beforeEach(() => {
  for (const ask of Object.values(server)) ask.mockClear();
  // An answer one test had ready and did not use is not the next one's.
  server.invalidateAll.mockReset();
});
afterEach(() => stop());

describe('what they hold', () => {
  it('is nothing for somebody with no plan, and is not that when it was not read', () => {
    open({ data: null, loadError: false });
    expect(standing.effective).toBeNull();
    expect(standing.loadError).toBe(false);
    stop();
    open({ data: null, loadError: true });
    expect(standing.loadError).toBe(true);
  });

  it('is named as the space names it now, and else as it was when they bought it', () => {
    open(held());
    expect(standing.planName).toBe('Pro');
    stop();
    open(held({ tierId: 'withdrawn' }));
    expect(standing.planName).toBe('Pro, as it was');
  });

  it('shows a waiting move only while the plan is active, and never loses it', () => {
    const pendingTierChange = { tierId: 'basic' } as never;
    open(held({ pendingTierChange }));
    expect(standing.moveShown).toBe(standing.pendingMove);
    stop();
    open(held({ pendingTierChange, cancelAtPeriodEnd: true }));
    expect(standing.moveShown).toBeNull();
    expect(standing.pendingMove).not.toBeNull();
  });

  it('knows of a payment in dispute, and that it is settled when that is read', () => {
    open(held({ disputedAt: '2026-12-20T00:00:00.000Z' }));
    expect(standing.disputed).toBe(true);
    expect(standing.effective).toBe('active');
    envelope = held({ disputedAt: null });
    flushSync();
    expect(standing.disputed).toBe(false);
    open(held());
    expect(standing.disputed).toBe(false);
  });

  it('follows a new read, and the same read again undoes nothing', () => {
    open(held());
    standing.flip({ tierId: 'plus', billingInterval: 'year' });
    // The page runs again over what it had.
    const same = envelope;
    envelope = undefined;
    envelope = same;
    flushSync();
    expect(standing.tierId).toBe('plus');
    // It reads again, and the server says otherwise.
    envelope = held();
    flushSync();
    expect(standing.tierId).toBe('pro');
    expect(standing.billingInterval).toBe('month');
  });

  it('puts back both the plan and its billing after a change is refused', () => {
    open(held({ amountCents: 1200 }));
    const putBack = standing.flip({ tierId: 'plus', billingInterval: null });
    expect([standing.tierId, standing.billingInterval]).toEqual([
      'plus',
      'month',
    ]);
    // What the new one costs them was not said, so the old sum is not either.
    expect(standing.paysCents).toBeNull();
    putBack();
    expect(standing.tierId).toBe('pro');
    expect(standing.paysCents).toBe(1200);
  });

  it('knows what they pay: with a change made now, and not with one that waits', () => {
    open(held({ amountCents: 1200 }));
    standing.flip({ tierId: null, billingInterval: null });
    expect(standing.paysCents).toBe(1200);
    standing.flip({
      tierId: 'plus',
      billingInterval: 'year',
      paysCents: 24000,
    });
    expect(standing.paysCents).toBe(24000);
    // The row a command answered with: its next bill is another sum.
    standing.take(
      held({
        amountCents: 500,
        heldAmountCents: 1200,
        pendingTierChange: { kind: 'plan' } as never,
      }).data as never
    );
    expect(standing.paysCents).toBe(1200);
  });
});

describe.each([
  ['Reactivate', 'reactivate', 'reactivateSubscription', ENDING, 'cancelling'],
  ['Resume', 'resume', 'resumeSubscription', PAUSED, 'paused'],
] as const)('%s', (_, act, ask, before, was) => {
  const error = () =>
    act === 'reactivate' ? standing.reactivateError : standing.resumeError;
  const busy = () =>
    act === 'reactivate' ? standing.reactivating : standing.resuming;

  it('shows it at once, asks once, and tells what else shows the plan', async () => {
    open(before);
    expect(standing.effective).toBe(was);
    const { answer, settle } = answerLater();
    server[ask].mockReturnValue(answer);
    const done = standing[act]();
    void standing[act]();
    expect(standing.effective).toBe('active');
    expect(busy()).toBe(true);
    settle({ success: true });
    await done;
    expect(server[ask]).toHaveBeenCalledExactlyOnceWith({
      organizationId: ORG,
    });
    expect(server.invalidate).toHaveBeenCalledWith('account:subscriptions');
    expect(server.invalidateCollection.mock.calls).toEqual([
      ['library'],
      ['subscription'],
    ]);
    expect(busy()).toBe(false);
  });

  it('asks nothing for a plan that is active already', async () => {
    open(held());
    await standing[act]();
    expect(server[ask]).not.toHaveBeenCalled();
  });

  it('puts the plan back, and says why, when it is refused', async () => {
    open(before);
    server[ask].mockResolvedValue({
      success: false,
      code: 'CONFLICT',
      message: 'No.',
    });
    await standing[act]();
    expect(standing.effective).toBe(was);
    expect(error()).toBe('No.');
    expect(busy()).toBe(false);
    expect(server.invalidate).not.toHaveBeenCalled();
    expect(server.invalidateAll).not.toHaveBeenCalled();
  });

  const NOBODY = [
    ['the line drops', () => Promise.reject(new Error('Failed to fetch'))],
    [
      'what came back could not be read',
      () =>
        Promise.resolve({
          success: false,
          code: undefined,
          message: 'An unexpected error occurred',
        }),
    ],
    [
      'the server broke on it',
      () =>
        Promise.resolve({
          success: false,
          code: 'INTERNAL_ERROR',
          status: 500,
          message: 'An unexpected error occurred',
        }),
    ],
  ] as const;

  it.each(
    NOBODY
  )('when %s it may be done: the plan is read again, and shown as it is', async (__, answer) => {
    open(before);
    server[ask].mockImplementation(answer);
    server.invalidateAll.mockImplementationOnce(async () => {
      // Until it is known there is no second press.
      expect(busy()).toBe(true);
      envelope = held();
      flushSync();
    });
    await standing[act]();
    expect(standing.effective).toBe('active');
    expect(error()).toBe(m.pricing_refusal_change_unconfirmed());
    expect(busy()).toBe(false);
  });

  it.each(
    NOBODY
  )('when %s and it cannot be read again either, a reload is asked for', async (__, answer) => {
    open(before);
    server[ask].mockImplementation(answer);
    server.invalidateAll.mockRejectedValueOnce(new Error('down'));
    await standing[act]();
    expect(standing.effective).toBe(was);
    expect(error()).toBe(m.pricing_refusal_change_unconfirmed_reload());
    expect(busy()).toBe(false);
  });
});

describe('Update payment', () => {
  const went = vi.fn();
  beforeEach(() => {
    went.mockClear();
    vi.stubGlobal('window', {
      location: {
        set href(to: string) {
          went(to);
        },
      },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    address = 'http://space.test/pricing';
  });

  it('goes to the card’s own page, and comes back here', async () => {
    open(held({ status: 'past_due' }));
    server.openBillingPortal.mockResolvedValue({ url: 'https://pay.test/x' });
    await standing.updatePayment();
    expect(server.openBillingPortal).toHaveBeenCalledExactlyOnceWith({
      returnUrl: 'http://space.test/pricing',
    });
    expect(went.mock.calls).toEqual([['https://pay.test/x']]);
  });

  it('never comes back to an address that starts a checkout by itself', async () => {
    address =
      'http://space.test/pricing?tierId=t1&billingInterval=year&for=film';
    open(held({ status: 'past_due' }));
    server.openBillingPortal.mockResolvedValue({ url: 'https://pay.test/x' });
    await standing.updatePayment();
    expect(server.openBillingPortal).toHaveBeenCalledExactlyOnceWith({
      returnUrl: 'http://space.test/pricing?billingInterval=year&for=film',
    });
  });

  it.each([
    ['there is none', () => Promise.resolve(null)],
    ['it could not be asked', () => Promise.reject(new Error('no'))],
  ])('goes to the account’s plans when %s', async (_, answer) => {
    open(held({ status: 'past_due' }));
    server.openBillingPortal.mockImplementation(answer);
    await standing.updatePayment();
    expect(went.mock.calls).toEqual([['/account/subscriptions']]);
    expect(standing.openingPayment).toBe(false);
  });
});
