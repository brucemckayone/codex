/**
 * One plan of a closing space, against a stand-in for Stripe that keeps its
 * own books. The space is closed on 10 January 2027 at noon.
 *
 * The stand-in forgets idempotency keys on purpose: Stripe does after 24
 * hours, and a closing can be taken up again days later.
 */
import type Stripe from 'stripe';
import { describe, expect, it, vi } from 'vitest';
import {
  type ClosingLedger,
  type ClosingLine,
  closePlan,
  isSetToEndByMember,
} from '../space-closing-plan';
import type { PaidBack } from '../space-closing-words';

const at = (iso: string) => Date.parse(iso) / 1000;
const NOON = '2027-01-10T12:00:00Z';
const MONTH = ['2026-12-28T09:00:00Z', '2027-01-28T09:00:00Z'] as const;
const MOVED = ['2027-01-08T09:00:00Z', '2027-01-28T09:00:00Z'] as const;

type Refund = {
  amount: number;
  status: string;
  metadata: Record<string, string>;
};
interface Bill {
  id: string;
  status: 'paid' | 'open' | 'uncollectible' | 'void';
  lines: ReadonlyArray<readonly [cents: number, start: string, end: string]>;
  paid: number;
  credit?: number;
  dispute?: 'needs_response' | 'lost' | 'won';
  refunds?: Refund[];
}

const refusal = (code: string) => Object.assign(new Error(code), { code });

/** Everything outside this process: Stripe, our table, and the post. */
function world(
  bills: Bill[],
  over: {
    status?: string;
    line?: Partial<ClosingLine>;
    canceled_at?: number;
  } = {}
) {
  const now = { at: at(NOON) };
  const plan = {
    id: 'sub_1',
    status: over.status ?? 'active',
    ended_at: null as number | null,
    canceled_at: over.canceled_at ?? null,
    cancellation_details: { comment: null as string | null },
  };
  const line: ClosingLine = {
    id: 'line_1',
    organizationId: 'space_1',
    stripeSubscriptionId: plan.id,
    state: 'listed',
    endedAt: null,
    setToEndByMember: false,
    wasSetToEnd: false,
    offSaleAt: null,
    ...over.line,
  };
  const row: { state: string; paid?: PaidBack } = { state: 'listed' };
  const letters: Array<PaidBack & { endedAt: Date }> = [];
  const alerts = vi.fn();

  /** Which step out here is cut off, and whether it had happened by then. */
  const cut = { step: -1, isDone: false };
  let step = 0;
  const outside =
    <A extends unknown[], R>(work: (...args: A) => R) =>
    async (...args: A): Promise<R> => {
      const isCut = step++ === cut.step;
      if (isCut && !cut.isDone) throw new Error('cut off before');
      const answer = work(...args);
      if (isCut) throw new Error('cut off after');
      return answer;
    };

  const billOf = (id: string) => {
    const bill = bills.find((b) => b.id === id || `ch_${b.id}` === id);
    if (!bill) throw new Error(`no such bill: ${id}`);
    bill.refunds ??= [];
    return bill as Bill & { refunds: Refund[] };
  };
  const asInvoice = (b: Bill) => ({
    id: b.id,
    status: b.status,
    amount_paid: b.paid,
    total: b.paid + (b.credit ?? 0),
    starting_balance: -(b.credit ?? 0),
    lines: {
      has_more: false,
      data: b.lines.map(([amount, start, end]) => ({
        amount,
        period: { start: at(start), end: at(end) },
      })),
    },
    payments: { data: [{ payment: { charge: `ch_${b.id}` } }] },
  });
  const stripe = {
    subscriptions: {
      retrieve: outside(() => ({ ...plan })),
      cancel: outside(() => {
        if (plan.status === 'canceled') throw refusal('resource_missing');
        plan.status = 'canceled';
        plan.ended_at = now.at;
        plan.canceled_at = now.at;
        return { ...plan };
      }),
    },
    invoices: {
      list: outside(({ status }: { status: string }) => ({
        data: bills.filter((b) => b.status === status).map(asInvoice),
      })),
      voidInvoice: outside((id: string) => {
        billOf(id).status = 'void';
      }),
    },
    refunds: {
      list: outside(({ charge }: { charge: string }) => ({
        data: billOf(charge).refunds.map((r) => ({ ...r })),
      })),
      create: outside(
        (asked: {
          charge: string;
          amount: number;
          metadata: Record<string, string>;
        }) => {
          const bill = billOf(asked.charge);
          if (bill.dispute && bill.dispute !== 'won') {
            throw refusal('charge_disputed');
          }
          const back = bill.refunds.reduce((sum, r) => sum + r.amount, 0);
          if (asked.amount + back > bill.paid) throw new Error('too much');
          bill.refunds.push({ ...asked, status: 'succeeded' });
          return { id: 're', status: 'succeeded', amount: asked.amount };
        }
      ),
    },
    disputes: {
      list: outside(({ charge }: { charge: string }) => {
        const { dispute } = billOf(charge);
        return { data: dispute ? [{ status: dispute }] : [] };
      }),
    },
  };
  const ledger: ClosingLedger = {
    ended: outside(
      (_: string, ending: { at: Date; setToEndByMember: boolean }) => {
        if (row.state !== 'listed') return;
        row.state = 'ended';
        line.state = 'ended';
        line.endedAt = ending.at;
        line.setToEndByMember = ending.setToEndByMember;
      }
    ),
    paidBack: outside((_: string, paid: PaidBack) => {
      if (row.state !== 'ended') return;
      row.state = 'paid_back';
      line.state = 'paid_back';
      row.paid = paid;
    }),
    claimLetter: outside(() => {
      if (row.state !== 'paid_back' || !row.paid || !line.endedAt) return;
      row.state = 'told';
      return { ...row.paid, endedAt: line.endedAt };
    }),
  };

  return {
    plan,
    row,
    letters,
    alerts,
    cut,
    now,
    /** Works the plan once, from where it stands. */
    run: () => {
      step = 0;
      return closePlan(
        {
          stripe: stripe as unknown as Stripe,
          ledger,
          environment: 'test',
          obs: { error: alerts },
          tell: (_, paid) => letters.push(paid),
        },
        { ...line }
      );
    },
    steps: () => step,
    refunded: () => bills.map((b) => (b.refunds ?? []).map((r) => r.amount)),
  };
}

const month = (over: Partial<Bill> = {}): Bill => ({
  id: 'in_1',
  status: 'paid',
  lines: [[1000, ...MONTH]],
  paid: 1000,
  ...over,
});

describe('what a member gets back', () => {
  it.each<[string, Bill[], Partial<PaidBack>, number[][]]>([
    [
      'a month of £10, 18 of 31 days left',
      [month()],
      {
        money: 'paid_back',
        refundCents: 581,
        refundParts: [581],
        daysLeft: 18,
      },
      [[581]],
    ],
    [
      'moved up from £5: a part of each payment',
      [
        month({
          id: 'in_2',
          lines: [
            [-323, ...MOVED],
            [646, ...MOVED],
          ],
          paid: 323,
        }),
        month({ lines: [[500, ...MONTH]], paid: 500 }),
      ],
      { money: 'paid_back', refundCents: 582, refundParts: [291, 291] },
      [[291], [291]],
    ],
    [
      'a payment was due: nothing for it, and the bill is dropped',
      [
        month({ id: 'in_2', status: 'open', paid: 0 }),
        month({ lines: [[1000, '2026-11-28T09:00:00Z', MONTH[0]]] }),
      ],
      { money: 'due_dropped', refundCents: 0, refundParts: [] },
      [[], []],
    ],
    [
      'a payment was due and Stripe has given up on it: its page can still be paid',
      [month({ id: 'in_2', status: 'uncollectible', paid: 0 })],
      { money: 'due_dropped', refundCents: 0, refundParts: [] },
      [[]],
    ],
    [
      'half of it given back before: never more than is left of it',
      [
        month({
          refunds: [{ amount: 500, status: 'succeeded', metadata: {} }],
        }),
      ],
      { money: 'paid_back', refundCents: 500 },
      [[500, 500]],
    ],
    [
      'an earlier refund that failed gave nothing back',
      [month({ refunds: [{ amount: 1, status: 'failed', metadata: {} }] })],
      { money: 'paid_back', refundCents: 581 },
      [[1, 581]],
    ],
    [
      'in dispute: the bank decides, and the closing goes on',
      [month({ dispute: 'needs_response' })],
      { money: 'bank_decides', refundCents: 0, daysLeft: 18 },
      [[]],
    ],
    [
      'a dispute that was lost: the bank gave it back',
      [month({ dispute: 'lost' })],
      { money: 'nothing', refundCents: 0 },
      [[]],
    ],
    [
      'partly from credit: the card part alone',
      [month({ paid: 600, credit: 400 })],
      { money: 'credit', refundCents: 349 },
      [[349]],
    ],
    [
      'all from credit',
      [month({ paid: 0, credit: 1000 })],
      { money: 'credit', refundCents: 0, daysLeft: 18 },
      [[]],
    ],
  ])('%s', async (_, bills, told, refunded) => {
    const w = world(bills);
    await w.run();
    expect(w.plan.status).toBe('canceled');
    expect(w.letters).toEqual([
      expect.objectContaining({ ...told, endedAt: new Date(NOON) }),
    ]);
    expect(w.refunded()).toEqual(refunded);
    // None is left that could still be paid.
    expect(
      bills.filter((b) => b.status !== 'paid' && b.status !== 'void')
    ).toEqual([]);
    // Support hears of credit, which nobody gives back by itself.
    expect(w.alerts).toHaveBeenCalledTimes(told.money === 'credit' ? 1 : 0);
  });

  // The figures of docs/payments/closing-a-space.md, "What is paid back".
  it('moved to a year five days ago: never more than the yearly bill took', async () => {
    const moved = '2027-01-08T09:00:00Z';
    const w = world([
      month({
        id: 'in_year',
        lines: [
          [-645, ...MOVED],
          [10_000, moved, '2028-01-08T09:00:00Z'],
        ],
        paid: 9355,
      }),
      month(),
    ]);
    w.now.at = at('2027-01-13T09:00:00Z');
    await w.run();
    expect(w.letters[0]).toMatchObject({
      refundCents: 9839,
      refundParts: [9355, 484],
      daysLeft: 360,
    });
  });

  it('ended already, a while ago: its days are counted from then', async () => {
    const w = world([month()], { status: 'canceled' });
    w.plan.ended_at = at('2027-01-01T09:00:00Z');
    await w.run();
    expect(w.letters[0]).toMatchObject({ daysLeft: 27, refundCents: 871 });
  });
});

describe('who had set it to end', () => {
  const canceled_at = at('2026-12-30T09:00:00Z');
  const before = new Date('2026-12-29T09:00:00Z');
  const after = new Date('2027-01-02T09:00:00Z');
  const line = (offSaleAt: Date | null, wasSetToEnd = true) =>
    ({ wasSetToEnd, offSaleAt }) as ClosingLine;
  const live = (
    comment: string | null = null,
    when: number | null = canceled_at
  ) =>
    ({
      canceled_at: when,
      cancellation_details: { comment },
    }) as unknown as Stripe.Subscription;

  it.each([
    ['not before the closing began', line(null, false), live(), false],
    ['a membership: only its member can', line(null), live(), true],
    ['before its portal went off sale: its member', line(after), live(), true],
    ['once it was off sale: the space', line(before), live(), false],
    ['no date to go by: the space', line(before), live(null, null), false],
    [
      'the space said so, and the portal is on sale again',
      line(null),
      live('Its portal is no longer offered'),
      false,
    ],
  ])('%s', (_, a, b, isMembers) => {
    expect(isSetToEndByMember(a, b)).toBe(isMembers);
  });

  it('its member: nothing back, and the letter knows why', async () => {
    const w = world([month()], {
      canceled_at,
      line: { wasSetToEnd: true },
    });
    await w.run();
    expect(w.refunded()).toEqual([[]]);
    expect(w.letters).toEqual([
      expect.objectContaining({ money: 'own_choice', refundCents: 0 }),
    ]);
  });

  it('the space: paid back like any other', async () => {
    const w = world([month()], {
      canceled_at,
      line: { wasSetToEnd: true, offSaleAt: before },
    });
    await w.run();
    expect(w.refunded()).toEqual([[581]]);
  });
});

describe('it stops anywhere, and is started again', () => {
  const bills = () => [
    month({ id: 'in_3', status: 'open', paid: 0 }),
    month({
      id: 'in_2',
      lines: [
        [-323, ...MOVED],
        [646, ...MOVED],
      ],
      paid: 323,
    }),
    month({ lines: [[500, ...MONTH]], paid: 500 }),
  ];

  it('at every step, before or after it was done: the same money once, at most one letter', async () => {
    const whole = world(bills());
    await whole.run();
    const steps = whole.steps();
    // Ending, dropping the bill, two refunds, three notes: it is all in there.
    expect(steps).toBeGreaterThan(10);
    expect(whole.refunded()).toEqual([[], [291], [291]]);

    let withoutLetter = 0;
    for (let step = 0; step < steps; step++) {
      for (const isDone of [false, true]) {
        const w = world(bills());
        Object.assign(w.cut, { step, isDone });
        await expect(w.run()).rejects.toThrow('cut off');
        // Taken up a day and a half later. What isn't ended yet then has 17 days
        // left, not 18: 500 * 17 / 31, and 323 * 17 / 20.
        w.cut.step = -1;
        const wasEnded = w.plan.status === 'canceled';
        w.now.at += 36 * 60 * 60;
        await w.run();

        const where = `step ${step}, ${isDone ? 'after' : 'before'}`;
        expect(w.plan.status, where).toBe('canceled');
        expect(w.row.state, where).toBe('told');
        expect(w.refunded(), where).toEqual(
          wasEnded ? [[], [291], [291]] : [[], [275], [275]]
        );
        expect(w.letters.length, where).toBeLessThanOrEqual(1);
        if (w.letters.length === 0) withoutLetter += 1;
      }
    }
    // Only where it was cut off right after the letter was claimed.
    expect(withoutLetter).toBe(1);
  });

  it('a third time and a fourth, with nothing left to do: nothing happens', async () => {
    const w = world(bills());
    await w.run();
    await w.run().catch(() => {});
    await w.run().catch(() => {});
    expect(w.refunded()).toEqual([[], [291], [291]]);
    expect(w.letters).toHaveLength(1);
  });
});
