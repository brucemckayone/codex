/**
 * A portal of theirs that is closed to them now, and what may be offered for
 * it. The way back in is its price or a plan, and somebody whose payment is
 * being looked into must never be shown either: they have paid, and are asked
 * for nothing until that is settled.
 *
 * So it is offered only when it was said that nothing holds it back. A copy
 * from before the server said so has no word for it, and then nothing is.
 */
import * as m from '$paraglide/messages';

type Hold = 'purchase_dispute' | 'subscription_dispute';

export type WayBack =
  /** Nothing holds it: its price, or the plans that have it, may be shown. */
  | { kind: 'offer' }
  /** A payment for it is being looked into. */
  | { kind: 'held'; by: Hold }
  /** It is closed, and why was not said. */
  | { kind: 'unsaid' };

/** What the rule reads: a card on For you and Portals, or a row in the Library. */
export interface MaybeClosed {
  /** May they go in now? Absent on an older copy. */
  open?: boolean;
  noPath?: string | null;
  disputeHold?: Hold | null;
}

/** Null for one that is not closed, as far as was said. */
export function wayBackOf(portal: MaybeClosed): WayBack | null {
  const { disputeHold } = portal;
  if (disputeHold) return { kind: 'held', by: disputeHold };
  if (portal.open !== false && portal.noPath !== 'closed') return null;
  return { kind: disputeHold === null ? 'offer' : 'unsaid' };
}

/** What one that is held back says for itself, as the Library has always said it. */
export const heldWords = (): string => m.access_paused_dispute_label();
