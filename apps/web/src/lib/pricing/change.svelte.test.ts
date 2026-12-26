/**
 * The change-plan dialog, without a page: answers that come too late, what a
 * confirm sends, and where focus goes. Its whole course on today's page is in
 * that page's own tests.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';

const server = vi.hoisted(() => ({
  previewSubscriptionTierChange: vi.fn(),
  changeSubscriptionTier: vi.fn(),
  keepCurrentPlan: vi.fn(),
  invalidateAll: vi.fn(),
  tellTheRest: vi.fn(),
}));
vi.mock('$lib/remote/subscription.remote', () => ({
  previewSubscriptionTierChange: server.previewSubscriptionTierChange,
  changeSubscriptionTier: server.changeSubscriptionTier,
  keepCurrentPlan: server.keepCurrentPlan,
}));
vi.mock('$app/navigation', () => ({ invalidateAll: server.invalidateAll }));
vi.mock('./tell-the-rest', () => ({ tellTheRest: server.tellTheRest }));

import type {
  PendingTierChange,
  SubscriptionTier,
  TierChangePreview,
} from '$lib/types';
import { createChange } from './change.svelte';
import { createKeep, type KeepOutcome } from './keep.svelte';
import type { Standing } from './standing.svelte';

const tier = (id: string) => ({ id, name: id }) as SubscriptionTier;
const basic = tier('basic');
const top = tier('top');
const MOVE: PendingTierChange = {
  kind: 'plan',
  tierId: 'basic',
  tierName: 'Basic',
  amountCents: 500,
  billingInterval: 'month',
  effectiveAt: '2027-01-12T00:00:00.000Z',
  laterPrice: null,
};

const preview = (over: Partial<TierChangePreview> = {}): TierChangePreview => ({
  amountDueCents: 700,
  prorationLineItems: [],
  newRecurringAmountCents: 2500,
  newRecurringInterval: 'month',
  prorationDate: 111,
  isUpgrade: true,
  takesEffect: 'now',
  currentPeriodEnd: '2027-01-12T00:00:00.000Z',
  billingChange: null,
  replaces: null,
  ...over,
});
const shows = (over: Partial<TierChangePreview> = {}) => ({
  success: true,
  data: preview(over),
});

/** Pending until it is told how it went. */
function later() {
  let settle: (answer: unknown) => void = () => {};
  const answer = new Promise((done) => {
    settle = done;
  });
  return { answer, settle };
}

function setUp(waiting: PendingTierChange | null = null) {
  const putBack = vi.fn();
  const standing = {
    tierId: 'pro',
    planName: 'Pro',
    periodEnd: '2027-01-12T00:00:00.000Z',
    pendingMove: waiting,
    moveShown: waiting,
    take: vi.fn(),
    flip: vi.fn(() => putBack),
    moveReplaced: vi.fn(),
  };
  const place = (id: string) => {
    const el = document.createElement('button');
    el.id = id;
    document.body.appendChild(el);
    return el;
  };
  const places = {
    outcome: place('outcome'),
    keep: waiting ? place('keep') : null,
    manage: place('manage'),
  };
  const opener = place('opener');
  opener.focus();
  const keep = createKeep(standing as unknown as Standing, () => 'org');
  const change = createChange({
    standing: standing as unknown as Standing,
    keep,
    org: () => ({ id: 'org', name: 'Marrow' }),
    interval: () => 'month',
    showBy: vi.fn(),
    places: {
      outcome: () => places.outcome,
      keep: () => places.keep,
      manage: () => places.manage,
    },
  });
  return { change, keep, standing, putBack, places, opener };
}

beforeEach(() => {
  for (const mock of Object.values(server)) mock.mockReset();
  document.body.replaceChildren();
});

describe('a preview that comes too late', () => {
  test('is dropped when the dialog was closed meanwhile', async () => {
    const asked = later();
    server.previewSubscriptionTierChange.mockReturnValue(asked.answer);
    const { change } = setUp();
    const asking = change.ask(top);
    expect(change.previewLoading).toBe(true);
    change.close();
    asked.settle(shows());
    await asking;
    expect(change.preview).toBeNull();
    expect(change.open).toBe(false);
  });

  test('is dropped when Escape closed it: the plan is still the same one', async () => {
    const asked = later();
    server.previewSubscriptionTierChange.mockReturnValue(asked.answer);
    const { change } = setUp();
    const asking = change.ask(top);
    change.open = false;
    asked.settle(shows());
    await asking;
    expect(change.preview).toBeNull();
  });

  test('never prices another plan: only the plan now open is shown', async () => {
    const first = later();
    const second = later();
    server.previewSubscriptionTierChange
      .mockReturnValueOnce(first.answer)
      .mockReturnValueOnce(second.answer);
    const { change } = setUp();
    const one = change.ask(basic);
    const two = change.ask(top);
    first.settle(shows({ amountDueCents: 1 }));
    await one;
    expect(change.preview).toBeNull();
    // The wait shown is the second one's, and it is still out.
    expect(change.previewLoading).toBe(true);
    second.settle(shows());
    await two;
    expect(change.preview?.amountDueCents).toBe(700);
    expect(change.previewLoading).toBe(false);
  });
});

describe('a confirm', () => {
  test('sends what the preview said, and nothing with no preview', async () => {
    const { change, standing } = setUp();
    await change.confirm(top);
    expect(server.changeSubscriptionTier).not.toHaveBeenCalled();
    expect(standing.flip).not.toHaveBeenCalled();

    server.previewSubscriptionTierChange.mockResolvedValue(
      shows({ quote: 'q1' })
    );
    server.changeSubscriptionTier.mockResolvedValue({ success: true });
    await change.ask(top);
    await change.confirm(top);
    expect(server.changeSubscriptionTier.mock.calls).toEqual([
      [
        {
          organizationId: 'org',
          newTierId: 'top',
          billingInterval: 'month',
          prorationDate: 111,
          newRecurringAmountCents: 2500,
          quote: 'q1',
        },
      ],
    ]);
  });

  test.each([
    [
      'now, and what they pay as the preview says it',
      {},
      { tierId: 'top', billingInterval: 'month', paysCents: 2500 },
    ],
    [
      'at the renewal',
      { takesEffect: 'period_end' as const },
      { tierId: null, billingInterval: null },
    ],
    [
      'the plan now and its billing later',
      {
        billingChange: {
          interval: 'month' as const,
          amountCents: 500,
          effectiveAt: '2027-09-03T00:00:00.000Z',
        },
      },
      { tierId: 'top', billingInterval: null },
    ],
  ])('flips only what changes at once: %s', async (_name, over, flipped) => {
    server.previewSubscriptionTierChange.mockResolvedValue(shows(over));
    server.changeSubscriptionTier.mockResolvedValue({ success: true });
    const { change, standing } = setUp();
    await change.ask(top);
    await change.confirm(top);
    expect(standing.flip).toHaveBeenCalledWith(flipped);
  });

  test('refused: put back. No answer: it may be made, so left, and no retry', async () => {
    server.previewSubscriptionTierChange.mockResolvedValue(shows());
    const { change, putBack } = setUp();
    await change.ask(top);

    server.changeSubscriptionTier.mockResolvedValueOnce({
      success: false,
      code: 'INTERNAL_ERROR',
      status: 500,
    });
    await change.confirm(top);
    expect(putBack).toHaveBeenCalledTimes(1);
    expect(change.refusedForGood).toBe(false);

    server.changeSubscriptionTier.mockRejectedValueOnce(new Error('gone'));
    await change.confirm(top);
    expect(putBack).toHaveBeenCalledTimes(1);
    expect(change.refusedForGood).toBe(true);
    expect(server.invalidateAll).toHaveBeenCalled();
  });
});

describe('where focus goes as it closes', () => {
  const kept: KeepOutcome = { kind: 'failed' };

  test('to Keep’s line first, then the button that opened it', () => {
    server.previewSubscriptionTierChange.mockResolvedValue(shows());
    const { change, keep, places, opener } = setUp(MOVE);
    change.chooseTier(basic, false);
    expect(change.closeFocus()).toBe(opener);
    keep.show(kept, MOVE);
    expect(change.closeFocus()).toBe(places.outcome);
  });

  test('to the notice’s Keep, or Manage plan with none, when it cannot', () => {
    server.previewSubscriptionTierChange.mockResolvedValue(shows());
    const waiting = setUp(MOVE);
    waiting.change.chooseTier(basic, false);
    waiting.opener.disabled = true;
    expect(waiting.change.closeFocus()).toBe(waiting.places.keep);

    document.body.replaceChildren();
    const still = setUp();
    still.change.chooseTier(basic, false);
    still.opener.remove();
    expect(still.change.closeFocus()).toBe(still.places.manage);
  });
});
