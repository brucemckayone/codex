import { PRICE_LIMITS } from '@codex/constants';
import type {
  OpenPortal,
  PortalDoc,
  PortalNeed,
  PortalPayers,
} from '@codex/shared-types';

/**
 * What the rule can't see in the document. The studio gives what it was told
 * when the portal was opened. A server gives its OWN rows, never what a browser
 * says of them.
 */
export interface PortalAround {
  /** The ids of the pieces and the film it names that still exist. */
  there: ReadonlySet<string>;
  /** Those of them that are published, so people can open them. */
  open: ReadonlySet<string>;
  /** Those of them that can't be put in any more: {@link PortalPieceNamed.left}. */
  left: ReadonlySet<string>;
  /**
   * The ids of the space's memberships that are sold. One it names that was
   * deleted opens nothing, and its page leaves it out.
   */
  memberships: ReadonlySet<string>;
  /** Whether whoever is paid for it is on the space's team. */
  makerIsHere: boolean;
  payoutsReady: boolean;
  /** {@link OpenPortal.spacePayoutsReady}. */
  spacePayoutsReady: boolean;
  plan: {
    /** What it is sold for by the month and the year now, null for neither. */
    now: Pick<PortalDoc['price'], 'monthly' | 'yearly'>;
    /** {@link OpenPortal.lastPlan}. */
    last: OpenPortal['lastPlan'];
    payers: PortalPayers;
    /** Whether a publish can set one at all. */
    ready: boolean;
  };
  /**
   * The fields its page can't do without (`needs` in `PORTAL_PAGES`) and that
   * are empty. None for a portal on its old page.
   */
  pageLacks: readonly string[];
}

/** Any price that was typed is one, also one too low to sell at. */
const isSet = (pence: number | null) => pence !== null;
const isLow = (pence: number | null) =>
  pence !== null && pence < PRICE_LIMITS.MIN_CENTS;

export interface PriceFault {
  price: 'once' | 'monthly' | 'yearly';
  /**
   * Too low to sell at, or emptied; missing while its other half is there; a
   * year that costs more than twelve months, or less than one.
   */
  why: 'low' | 'missing' | 'over_months' | 'under_month';
}

/**
 * What is wrong with a portal's prices, one fault for each that is. The maker
 * says it beside the price, and any of them stops a publish. The last two are
 * the checkout's own rules for a plan (`YEARLY_PRICE_BELOW_MONTHLY`).
 */
export function priceFaults({
  once,
  monthly,
  yearly,
}: PortalDoc['price']): PriceFault[] {
  const faults: PriceFault[] = [];
  if (isLow(once)) faults.push({ price: 'once', why: 'low' });
  // The yearly price stands or falls with the monthly one.
  if (monthly === null && yearly !== null)
    faults.push({ price: 'monthly', why: 'missing' });
  if (yearly === null && monthly !== null)
    faults.push({ price: 'yearly', why: 'missing' });
  if (isLow(monthly)) faults.push({ price: 'monthly', why: 'low' });
  if (isLow(yearly)) faults.push({ price: 'yearly', why: 'low' });
  if (monthly === null || yearly === null || isLow(monthly) || isLow(yearly))
    return faults;
  if (yearly > monthly * 12)
    faults.push({ price: 'yearly', why: 'over_months' });
  if (yearly < monthly) faults.push({ price: 'yearly', why: 'under_month' });
  return faults;
}

/**
 * Whether a publish can't give it this price by the month, or by the year. It
 * can always be taken away, and put back as it was: who pays goes on as they
 * are. Another one would have to reach them, and that isn't built.
 */
export function isHeld(
  which: 'monthly' | 'yearly',
  next: number | null,
  { now, last, payers, ready }: PortalAround['plan']
): boolean {
  if (next === now[which]) return false;
  if (!ready) return true;
  const was = now[which] ?? last?.[which];
  return next !== null && next !== was && payers[which] > 0;
}

/**
 * What stands between a portal and being on sale: the one rule for the marks on
 * the maker's steps, for the list, and for the publish that refuses.
 *
 * The order is fixed, and the list says the first: that whoever made it has
 * left, which nothing here puts right; what was deleted (people inside a live
 * portal meet that hole); a piece it can't take in; then in the order of the
 * steps; then what its page asks for.
 */
export function portalNeeds(
  doc: PortalDoc,
  around: PortalAround
): PortalNeed[] {
  const { there, open, memberships, plan } = around;
  const pieces = doc.stages.flatMap(({ practices }) =>
    practices.map(({ content }) => content)
  );
  const named = new Set(doc.film ? [doc.film, ...pieces] : pieces);
  const needs: PortalNeed[] = [];
  if (!around.makerIsHere) needs.push('maker_left');
  for (const id of named) if (!there.has(id)) needs.push(`gone:${id}`);
  // Whose portal can't be sold at all has nothing to put right in it: neither
  // the pieces they left behind, nor their account below.
  if (around.makerIsHere)
    for (const id of named)
      if (there.has(id) && around.left.has(id)) needs.push(`left:${id}`);
  if (!doc.title.trim()) needs.push('name');
  if (!pieces.some((id) => there.has(id) && open.has(id)))
    needs.push('practice');
  const { once, monthly, yearly } = doc.price;
  // Sold in any of the three ways, a membership among them: the owner's rule
  // for every priced item (22 October 2026), which a publish holds to as well.
  const sold =
    [once, monthly, yearly].some(isSet) ||
    doc.price.memberships.some((id) => memberships.has(id));
  if (!sold) needs.push('way_in');
  if (priceFaults(doc.price).length) needs.push('price');
  else if (isHeld('monthly', monthly, plan) || isHeld('yearly', yearly, plan))
    needs.push('plan');
  if (sold && around.makerIsHere && !around.payoutsReady) needs.push('payouts');
  // The checkout of a plan asks for this account; that of a sale once doesn't.
  if ([monthly, yearly].some(isSet) && !around.spacePayoutsReady)
    needs.push('payouts_space');
  for (const field of around.pageLacks) needs.push(`page:${field}`);
  return needs;
}
