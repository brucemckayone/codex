/**
 * A plan its member cancels while a payment is due, or while it is paused:
 * ended at once, and its open bill takes no money afterwards.
 *
 * Stripe is a small stand-in that keeps to its rules: a plan that has ended
 * stays so, a bill that is void can't be paid any more, and one that is paid
 * refuses to be voided.
 */
import type Stripe from 'stripe';
import { describe, expect, it, vi } from 'vitest';
import { endedOn, endNow } from '../ended-by-member';

type Bill = { id: string; status: string; amount_paid: number };

function stripeWith(
  status: string,
  bills: Bill[],
  /** Something that happens at Stripe right before one of our calls. */
  before: Partial<Record<'list' | 'cancel' | 'void', () => void>> = {}
) {
  const plan = { id: 'sub_1', status };
  const refunds: Array<{ charge: string; amount?: number }> = [];
  const calls: string[] = [];
  const once = (what: 'list' | 'cancel' | 'void') => {
    before[what]?.();
    delete before[what];
  };
  const billOf = (id: string) => {
    const bill = bills.find((b) => b.id === id);
    if (!bill) throw new Error(`no such bill: ${id}`);
    return bill;
  };
  const client = {
    subscriptions: {
      retrieve: async () => ({ ...plan }),
      cancel: async () => {
        once('cancel');
        calls.push('cancel');
        plan.status = 'canceled';
        return { ...plan };
      },
    },
    invoices: {
      list: async ({ status: only }: { status: string }) => {
        once('list');
        return { data: bills.filter((b) => b.status === only) };
      },
      retrieve: async (id: string) => ({
        ...billOf(id),
        payments: { data: [{ payment: { charge: `ch_${id}` } }] },
      }),
      voidInvoice: async (id: string) => {
        once('void');
        const bill = billOf(id);
        if (bill.status === 'paid') throw new Error('It is paid already');
        calls.push(`void ${id}`);
        bill.status = 'void';
      },
    },
    charges: { update: vi.fn() },
    refunds: {
      create: async (asked: { charge: string; amount?: number }) => {
        refunds.push(asked);
        return { id: 're_1', status: 'succeeded', amount: 1000, created: 0 };
      },
    },
  };
  /** Stripe's card try, or somebody on the bill's own page. */
  const pay = (id: string) => {
    const bill = billOf(id);
    if (bill.status === 'void') throw new Error('It is void');
    bill.status = 'paid';
    bill.amount_paid = 1000;
  };
  return { client: client as unknown as Stripe, plan, refunds, calls, pay };
}

const due = (id = 'in_due', status = 'open'): Bill => ({
  id,
  status,
  amount_paid: 0,
});

function end(world: ReturnType<typeof stripeWith>, status = world.plan.status) {
  const obs = { info: vi.fn(), error: vi.fn() };
  const ended = endNow(
    { stripe: world.client, environment: 'test', obs },
    { stripeSubscriptionId: 'sub_1', name: async () => 'Circle' },
    { id: 'sub_1', status } as Stripe.Subscription
  );
  return { ended, obs };
}

describe('a payment is due', () => {
  it('ends at once, and the open bill can take no money afterwards', async () => {
    const world = stripeWith('past_due', [due()]);
    const { ended, obs } = end(world);

    expect(await ended).toBe(true);
    // Ended first: with its bill dropped first it would be running again.
    expect(world.calls).toEqual(['cancel', 'void in_due']);
    expect(() => world.pay('in_due')).toThrow('It is void');
    expect(world.refunds).toEqual([]);
    expect(obs.error).not.toHaveBeenCalled();
  });

  it('drops every bill that could still be paid, also one given up on', async () => {
    const world = stripeWith('past_due', [
      due('in_new'),
      due('in_old', 'uncollectible'),
      { id: 'in_paid_before', status: 'paid', amount_paid: 1000 },
    ]);
    expect(await end(world).ended).toBe(true);
    expect(world.calls).toEqual(['cancel', 'void in_new', 'void in_old']);
    // A month they did have stays paid.
    expect(world.refunds).toEqual([]);
  });

  it('paid just before: it is not ended, for they have paid for the month', async () => {
    const world = stripeWith('past_due', [due()], {
      list: () => {
        world.pay('in_due');
        world.plan.status = 'active';
      },
    });
    expect(await end(world, 'past_due').ended).toBe(false);
    expect(world.calls).toEqual([]);
    expect(world.plan.status).toBe('active');
    expect(world.refunds).toEqual([]);
  });

  it.each([
    'cancel',
    'void',
  ] as const)('paid in the same moment, right before the %s: all of it goes back, under its name', async (moment) => {
    const world = stripeWith('past_due', [due()], {
      [moment]: () => world.pay('in_due'),
    });
    const { ended, obs } = end(world);

    expect(await ended).toBe(true);
    expect(world.refunds).toEqual([
      expect.objectContaining({ charge: 'ch_in_due' }),
    ]);
    // In full: no amount is named.
    expect(world.refunds[0]).not.toHaveProperty('amount');
    expect(world.client.charges.update).toHaveBeenCalledExactlyOnceWith(
      'ch_in_due',
      { metadata: { contentTitle: 'Circle' } }
    );
    expect(obs.error).not.toHaveBeenCalled();
  });

  it('a bill that cannot be dropped is told to support, and it has ended all the same', async () => {
    const world = stripeWith('past_due', [due()], {
      void: () => {
        throw new Error('A payment for it is under way');
      },
    });
    const { ended, obs } = end(world);
    expect(await ended).toBe(true);
    expect(world.plan.status).toBe('canceled');
    expect(obs.error).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('support'),
      expect.objectContaining({
        errorId: expect.any(String),
        invoiceId: 'in_due',
        stripeSubscriptionId: 'sub_1',
      })
    );
  });

  it('pressed again after it got no further than the ending: the bill goes too', async () => {
    const world = stripeWith('canceled', [due()]);
    expect(await end(world).ended).toBe(true);
    expect(world.calls).toEqual(['void in_due']);
  });
});

it('paused: it ends at once, and no bill is looked for', async () => {
  const world = stripeWith('paused', [due()]);
  expect(await end(world).ended).toBe(true);
  expect(world.calls).toEqual(['cancel']);
});

it.each([
  'active',
  'trialing',
  'incomplete',
  'unpaid',
])('%s: not ended here', async (status) => {
  const world = stripeWith(status, [due()]);
  expect(await end(world).ended).toBe(false);
  expect(world.calls).toEqual([]);
});

describe("the goodbye letter's day", () => {
  const at = (iso: string) => Date.parse(iso) / 1000;
  it('is the day it ended, also when it was set to end later', () => {
    const ended_at = at('2026-12-28T12:00:00Z');
    expect(endedOn({ ended_at, cancel_at: null })).toBe('28/12/2026');
    expect(endedOn({ ended_at, cancel_at: at('2027-01-28T12:00:00Z') })).toBe(
      '28/12/2026'
    );
  });
  it('is never a word in the place of a day', () => {
    expect(endedOn({ ended_at: null, cancel_at: null })).toMatch(
      /^\d{2}\/\d{2}\/\d{4}$/
    );
  });
});
