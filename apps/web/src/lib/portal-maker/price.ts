/**
 * A portal's prices, as they are typed and as they are changed.
 *
 * WHAT IS WRONG WITH A PRICE is not decided here. That is `priceFaults`, which
 * the publish goes by as well; here are only the words for it.
 *
 * NULL IS OFF. A price that was emptied is 0: still on, and too low to sell at.
 * Were it null, the box would be taken away from under the hand that empties it.
 */
import { PRICE_LIMITS } from '@codex/constants';
import type {
  PortalDocPrice,
  PortalFee,
  PortalMembership,
} from '@codex/shared-types';
import type { PriceFault } from '@codex/validation/pure';
import { formatCleanPrice } from '$lib/page-builder/offer-paths';
import * as m from '$paraglide/messages';

/** Higher than the draft may hold: it is not written down. */
export const TOO_HIGH = 'high';

/**
 * Pence, from what somebody typed: "1,250", "£12.50", "12,50". Nothing, or
 * something that is no number, is 0.
 */
export function penceOf(text: string): number | typeof TOO_HIGH {
  const bare = text
    .replace(/[£\s]/g, '')
    // A comma before one or two last digits is a decimal one. Before three it
    // stands between thousands.
    .replace(/,(\d{1,2})$/, '.$1')
    .replaceAll(',', '');
  const pence = /^\d*\.?\d*$/.test(bare)
    ? Math.round(Number.parseFloat(bare) * 100)
    : 0;
  if (!(pence > 0)) return 0;
  return pence > PRICE_LIMITS.MAX_CENTS ? TOO_HIGH : pence;
}

/** As it stands in its box: "12", "12.50", and nothing for nothing. */
export const poundsIn = (pence: number | null): string =>
  pence ? (pence / 100).toFixed(pence % 100 ? 2 : 0) : '';

// ── Changing them ────────────────────────────────────────────────────────────

const MONTHS_FOR_A_YEAR = 10;
export const yearOf = (monthly: number): number =>
  Math.min(monthly * MONTHS_FOR_A_YEAR, PRICE_LIMITS.MAX_CENTS);

/** The yearly price goes with the monthly one for as long as it is ten of them. */
export function setMonthly(price: PortalDocPrice, pence: number): void {
  const follows =
    price.monthly !== null && price.yearly === yearOf(price.monthly);
  price.monthly = pence;
  if (follows || price.yearly === null) price.yearly = yearOf(pence);
}

type Ways = Pick<PortalDocPrice, 'once' | 'monthly' | 'yearly' | 'memberships'>;
/** What a way in starts at when nothing was ever asked for it. */
const FIRST = { once: 5000, monthly: 1200 };

/** Turned on, it is what it was before: here, or on the live portal. */
export function turnOn(
  price: PortalDocPrice,
  way: 'once' | 'monthly',
  before: Partial<Ways>
): void {
  if (way === 'once') {
    price.once = before.once || FIRST.once;
    return;
  }
  price.monthly = before.monthly || FIRST.monthly;
  price.yearly = before.yearly || yearOf(price.monthly);
}

// ── What is said of them ─────────────────────────────────────────────────────

export function faultWords({ why }: PriceFault, price: PortalDocPrice): string {
  const monthly = price.monthly ?? 0;
  switch (why) {
    case 'low':
      return m.portal_maker_price_low();
    case 'missing':
      return m.portal_maker_price_missing();
    case 'over_months':
      return m.portal_maker_price_over_months({
        price: formatCleanPrice(monthly * 12),
      });
    case 'under_month':
      return m.portal_maker_price_under_month({
        price: formatCleanPrice(monthly),
      });
  }
}

/**
 * What the platform keeps of one payment. The sale works it out for itself, in
 * a package the browser can't have (`@codex/purchase`, revenue-calculator);
 * `fee-parity.test.ts` holds the two to the same pence.
 */
export const keptOf = (pence: number, { percent, least }: PortalFee): number =>
  Math.min(pence, Math.max(Math.ceil((pence * percent) / 10_000), least));

/** What reaches the space of one payment, or '' while that isn't known. */
export function comesIn(
  pence: number | null,
  fee: PortalFee | null,
  space: string
): string {
  if (!fee || !pence || pence < PRICE_LIMITS.MIN_CENTS) return '';
  const ours = keptOf(pence, fee);
  return m.portal_maker_price_comes({
    yours: formatCleanPrice(pence - ours),
    price: formatCleanPrice(pence),
    ours: formatCleanPrice(ours),
    space,
  });
}

/** This many months of a membership cost less than owning it: few will buy. */
const MANY_MONTHS = 24;

/** Advice, and no more: two prices that work against each other. */
export function worthKnowing(
  { once, monthly }: PortalDocPrice,
  opening: readonly PortalMembership[]
): string {
  const [cheapest] = [...opening].sort((a, b) => a.monthly - b.monthly);
  if (!cheapest?.monthly) return '';
  const { name } = cheapest;
  const month = formatCleanPrice(cheapest.monthly);
  if (once && once > cheapest.monthly * MANY_MONTHS)
    return m.portal_maker_price_worth_own({
      name,
      month,
      price: formatCleanPrice(once),
    });
  if (monthly && monthly >= cheapest.monthly)
    return m.portal_maker_price_worth_month({
      name,
      month,
      price: formatCleanPrice(monthly),
    });
  return '';
}
