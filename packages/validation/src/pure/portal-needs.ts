import { PRICE_LIMITS } from '@codex/constants';
import type { PortalDoc, PortalNeed } from '@codex/shared-types';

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
  /**
   * The ids of the space's memberships that exist. One it names that was
   * deleted opens nothing, and its page leaves it out.
   */
  memberships: ReadonlySet<string>;
  payoutsReady: boolean;
  /**
   * The fields its page can't do without and that are empty. The web works it
   * out, for only it knows the pages. None for a portal on its old page.
   */
  pageLacks: readonly string[];
}

/** Any price that was typed is one, also one too low to sell at. */
const isSet = (pence: number | null) => pence !== null;
const isLow = (pence: number | null) =>
  pence !== null && pence < PRICE_LIMITS.MIN_CENTS;

function isPriceWrong({ once, monthly, yearly }: PortalDoc['price']): boolean {
  if ([once, monthly, yearly].some(isLow)) return true;
  // The yearly price stands or falls with the monthly one.
  if (isSet(monthly) !== isSet(yearly)) return true;
  return monthly !== null && yearly !== null && yearly > monthly * 12;
}

/**
 * What stands between a portal and being on sale: the one rule for the marks on
 * the maker's steps, for the list, and for the publish that refuses.
 *
 * The order is fixed, and the list says the first: what was deleted (people
 * inside a live portal meet that hole), then in the order of the steps, then
 * what its page asks for.
 */
export function portalNeeds(
  doc: PortalDoc,
  { there, open, memberships, payoutsReady, pageLacks }: PortalAround
): PortalNeed[] {
  const pieces = doc.stages.flatMap(({ practices }) =>
    practices.map(({ content }) => content)
  );
  const named = new Set(doc.film ? [doc.film, ...pieces] : pieces);
  const needs: PortalNeed[] = [];
  for (const id of named) if (!there.has(id)) needs.push(`gone:${id}`);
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
  if (isPriceWrong(doc.price)) needs.push('price');
  if (sold && !payoutsReady) needs.push('payouts');
  for (const field of pageLacks) needs.push(`page:${field}`);
  return needs;
}
