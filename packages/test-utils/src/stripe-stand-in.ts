/**
 * Stripe, as far as a portal's prices need it, by what its public pages say:
 *
 * - a key that comes again gives the first answer, also a stored failure; the
 *   same key with other values is refused; a key is forgotten after a day;
 * - no price is made on a product that is put away, and no checkout is opened
 *   with what is put away.
 *
 * It can fail at the n-th call: refused with nothing done, no answer with
 * nothing done, or no answer and done all the same.
 *
 * https://docs.stripe.com/api/idempotent_requests
 */
import type Stripe from 'stripe';

type Fails = 'refused' | 'lost before' | 'lost after' | 'broken';
interface Thing {
  id: string;
  active: boolean;
  metadata: Record<string, string>;
}
interface Product extends Thing {
  name: string;
}
interface Price extends Thing {
  product: string;
  unit_amount: number;
  recurring: { interval: string };
}
interface Session {
  id: string;
  url: string;
  status: 'open' | 'expired';
  price: string;
}
const DAY = 86_400_000;

export function stripeStandIn() {
  const products = new Map<string, Product>();
  const prices = new Map<string, Price>();
  const sessions = new Map<string, Session>();
  const answers = new Map<
    string,
    { sent: string; at: number; answer?: unknown; error?: unknown }
  >();
  const calls: string[] = [];
  let failAt: { call: number; how: Fails } | null = null;
  let n = 0;

  const refuse = (message: string, type = 'StripeInvalidRequestError') =>
    Object.assign(new Error(message), { type });

  /** One call, as it goes there and comes back. */
  async function call<T>(
    name: string,
    sent: unknown,
    key: string | undefined,
    work: () => T
  ): Promise<T> {
    calls.push(name);
    const how = failAt?.call === calls.length ? failAt.how : null;
    if (how === 'lost before')
      throw refuse('no connection', 'StripeConnectionError');
    const text = JSON.stringify([name, sent]);
    const known = key === undefined ? undefined : answers.get(key);
    if (known && Date.now() - known.at < DAY) {
      if (known.sent !== text)
        throw refuse('another request has this key', 'StripeIdempotencyError');
      if (known.error) throw known.error;
      return structuredClone(known.answer) as T;
    }
    // What is checked before anything begins isn't kept under the key.
    if (how === 'refused') throw refuse('not like this');
    const keep = (it: { answer?: unknown; error?: unknown }) => {
      if (key !== undefined)
        answers.set(key, { sent: text, at: Date.now(), ...it });
    };
    if (how === 'broken') {
      const error = refuse('it broke there', 'StripeAPIError');
      keep({ error });
      throw error;
    }
    const answer = work();
    keep({ answer: structuredClone(answer) });
    if (how === 'lost after')
      throw refuse('no answer', 'StripeConnectionError');
    return structuredClone(answer);
  }

  const change = <T extends Thing>(
    all: Map<string, T>,
    id: string,
    to: object
  ) => {
    const it = all.get(id);
    if (!it) throw refuse(`No such thing: ${id}`);
    return Object.assign(it, to);
  };
  /** Whether somebody can begin to pay this price. */
  const canBeBought = (id: string | null) =>
    !!id &&
    !!prices.get(id)?.active &&
    !!products.get(prices.get(id)?.product ?? '')?.active;
  type Options = { idempotencyKey?: string };
  const stripe = {
    customers: {
      list: () => call('customers', {}, undefined, () => ({ data: [] })),
      create: (sent: object, o?: Options) =>
        call('customer', sent, o?.idempotencyKey, () => ({
          metadata: {},
          ...sent,
          id: `cus_${++n}`,
          created: Math.floor(Date.now() / 1000),
        })),
    },
    checkout: {
      sessions: {
        create: (sent: { line_items: { price: string }[] }, o?: Options) =>
          call('checkout', sent, o?.idempotencyKey, () => {
            const price = sent.line_items[0]?.price ?? '';
            if (!canBeBought(price)) throw refuse('This price is put away');
            const id = `cs_${++n}`;
            const it: Session = {
              id,
              url: `https://pay.test/${id}`,
              status: 'open',
              price,
            };
            sessions.set(id, it);
            return it;
          }),
        expire: (id: string) =>
          call('checkout off', { id }, undefined, () => {
            const it = sessions.get(id);
            if (it?.status !== 'open') throw refuse('It is not open');
            return Object.assign(it, { status: 'expired' as const });
          }),
      },
    },
    products: {
      create: (
        sent: { name: string; metadata?: Record<string, string> },
        o?: Options
      ) =>
        call('product', sent, o?.idempotencyKey, () => {
          const it = { id: `prod_${++n}`, active: true, metadata: {}, ...sent };
          products.set(it.id, it);
          return it;
        }),
      update: (id: string, sent: object, o?: Options) =>
        call('product on', { id, ...sent }, o?.idempotencyKey, () =>
          change(products, id, sent)
        ),
    },
    prices: {
      create: (sent: Omit<Price, 'id' | 'active'>, o?: Options) =>
        call(
          `price ${sent.recurring.interval}`,
          sent,
          o?.idempotencyKey,
          () => {
            if (!products.get(sent.product)?.active)
              throw refuse('This product is put away');
            const it = { ...sent, id: `price_${++n}`, active: true };
            prices.set(it.id, it);
            return it;
          }
        ),
      update: (id: string, sent: object, o?: Options) =>
        call('price off', { id, ...sent }, o?.idempotencyKey, () =>
          change(prices, id, sent)
        ),
    },
  };

  return {
    stripe: stripe as unknown as Stripe,
    products,
    prices,
    sessions,
    /** What was asked of it, in order. */
    calls,
    /** From now on, the n-th call fails so. */
    fail(call: number, how: Fails) {
      failAt = { call: calls.length + call, how };
    },
    works() {
      failAt = null;
    },
    canBeBought,
  };
}
