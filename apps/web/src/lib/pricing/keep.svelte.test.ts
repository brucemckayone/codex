/**
 * Keep current plan: what one press can come to. The page's own tests see it
 * from the notice; these are the answers they never give it.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';

const server = vi.hoisted(() => ({
  keepCurrentPlan: vi.fn(),
  invalidateAll: vi.fn(),
  tellTheRest: vi.fn(),
}));
vi.mock('$lib/remote/subscription.remote', () => ({
  keepCurrentPlan: server.keepCurrentPlan,
}));
vi.mock('$app/navigation', () => ({ invalidateAll: server.invalidateAll }));
vi.mock('./tell-the-rest', () => ({ tellTheRest: server.tellTheRest }));

import type { PendingTierChange } from '$lib/types';
import { createKeep } from './keep.svelte';
import type { Standing } from './standing.svelte';

const MOVE: PendingTierChange = {
  kind: 'plan',
  tierId: 'basic',
  tierName: 'Basic',
  amountCents: 500,
  billingInterval: 'month',
  effectiveAt: '2027-01-12T00:00:00.000Z',
  laterPrice: null,
};

/** Taking the kept plan clears the move, and the plan's name with it. */
function holding() {
  const standing = {
    pendingMove: MOVE as PendingTierChange | null,
    planName: 'Pro',
    periodEnd: '2027-01-12T00:00:00.000Z',
    take: vi.fn(() => {
      standing.pendingMove = null;
      standing.planName = 'another name';
    }),
  };
  return standing;
}

function setUp() {
  const standing = holding();
  const keep = createKeep(standing as unknown as Standing, () => 'org');
  return { standing, keep };
}

beforeEach(() => {
  server.keepCurrentPlan.mockReset();
  server.invalidateAll.mockReset();
  server.tellTheRest.mockReset();
});

describe('one press of Keep', () => {
  test('kept: names the plan and the move as they were, and tells the rest', async () => {
    server.keepCurrentPlan.mockResolvedValue({
      success: true,
      data: { amountCents: 1200 },
    });
    const { keep, standing } = setUp();
    expect(await keep.run()).toEqual({
      kind: 'kept',
      move: MOVE,
      plan: 'Pro',
      date: standing.periodEnd,
      amountCents: 1200,
    });
    expect(server.keepCurrentPlan.mock.calls).toEqual([
      [{ organizationId: 'org' }],
    ]);
    expect(standing.take).toHaveBeenCalledWith({ amountCents: 1200 });
    expect(server.tellTheRest).toHaveBeenCalledTimes(1);
  });

  test('a failure with no code may have kept it: read again, not "still set"', async () => {
    server.keepCurrentPlan.mockResolvedValue({ success: false });
    const { keep, standing } = setUp();
    expect(await keep.run()).toEqual({ kind: 'unconfirmed', reload: false });
    expect(server.invalidateAll).toHaveBeenCalledTimes(1);
    expect(standing.take).not.toHaveBeenCalled();
  });

  test('no answer, and the reading again fails too: a reload is asked for', async () => {
    server.keepCurrentPlan.mockRejectedValue(new Error('gone'));
    server.invalidateAll.mockRejectedValue(new Error('gone'));
    const { keep } = setUp();
    expect(await keep.run()).toEqual({ kind: 'unconfirmed', reload: true });
  });

  test('refused with a code: nothing changed, so nothing is read again', async () => {
    server.keepCurrentPlan.mockResolvedValue({
      success: false,
      code: 'INTERNAL_ERROR',
      status: 500,
    });
    const { keep } = setUp();
    expect(await keep.run()).toEqual({ kind: 'failed' });
    expect(server.invalidateAll).not.toHaveBeenCalled();
  });
});

describe('from the notice', () => {
  test('a second press while the first is out sends nothing', async () => {
    let settle: (answer: unknown) => void = () => {};
    server.keepCurrentPlan.mockReturnValue(
      new Promise((done) => {
        settle = done;
      })
    );
    const { keep } = setUp();
    const first = keep.fromNotice();
    expect(keep.busy).toBe(true);
    await keep.fromNotice();
    expect(server.keepCurrentPlan).toHaveBeenCalledTimes(1);

    settle({ success: false, code: 'INTERNAL_ERROR', status: 500 });
    await first;
    expect(keep.busy).toBe(false);
    expect(keep.outcome).toEqual({ kind: 'failed' });
    // The line names the move that is still set.
    expect(keep.failedMove).toEqual(MOVE);
    expect(keep.failedLine(keep.failedMove)).toContain('Basic');

    keep.clear();
    expect(keep.outcome).toBeNull();
  });
});
