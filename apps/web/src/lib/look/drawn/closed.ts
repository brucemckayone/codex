/**
 * A portal of theirs that is closed to them now, as the look says it: on its
 * band, in the names over the slider and as a line. What may be offered is
 * decided once, in `$lib/for-you/way-back`. This only has the words.
 *
 * The parts that draw a portal of theirs REQUIRE this answer, so a page cannot
 * forget to ask: somebody whose payment is being looked into would be sent to
 * a price.
 */
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import { type MaybeClosed, wayBackOf } from '$lib/for-you/way-back';
import * as m from '$paraglide/messages';
import { howPortal } from './say';

/** A card of theirs, or a row in the Library: what the rule and the price read. */
type MaybeClosedPortal = MaybeClosed & Parameters<typeof howPortal>[0];

export interface Closed {
  /** In a few words, where how far they are is said. */
  short: string;
  /** In full, on its band. */
  say: string;
  /**
   * The way back in: its sales page, and how it is had (null: not read yet, or
   * could not be). Null when nothing may be offered: then there is no price,
   * no plan and no way to either.
   */
  offer: { href: string; how: string | null } | null;
}

const NOT_THEIRS: ReadonlySet<string> = new Set();

/** Null for one that is open to them, as far as was said. */
export function closedOf(
  card: MaybeClosedPortal,
  access: ForYouRead<ForYouAccess>,
  salesHref: string
): Closed | null {
  const back = wayBackOf(card);
  if (!back) return null;
  if (back.kind === 'held') {
    return { short: m.drawn_held(), say: `${m.drawn_held()}.`, offer: null };
  }
  return {
    short: m.drawn_portals_closed_short(),
    say: m.drawn_portals_closed(),
    offer:
      back.kind === 'offer'
        ? { href: salesHref, how: howPortal(card, access, NOT_THEIRS).words }
        : null,
  };
}
