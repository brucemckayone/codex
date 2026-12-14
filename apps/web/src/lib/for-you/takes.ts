/**
 * What it takes (Org Home epic 5, Codex-4mxee.5.4): on For you, every card
 * that is not open to this person says what opens it, "Members" or its
 * price; one they bought says Bought; one open to them says nothing
 * (prototype H, kit/app.js `card`: "inside, a list is a tool: what you
 * cannot play yet says so in words").
 *
 * From the access kind the app already derives (`deriveContentAccessKind`)
 * and the rules the access context decides "included" by
 * (`decideIsIncluded`: a membership covers follower-gated pieces, and a
 * tier-gated piece only on one of its own plans). A label, never a gate: the
 * piece's page still decides.
 */
import type { JourneyCardView } from '$lib/page-builder';
import {
  type ContentAccessPolicyLike,
  deriveContentAccessKind,
} from '$lib/utils/content-access';
import { formatPrice } from '$lib/utils/format';
import * as m from '$paraglide/messages';
import type { ForYouPick } from './org';
import type { ForYouAccess, ForYouRead } from './types';

/** What a card says it takes: nothing (open), or the words for it. */
export type Takes =
  | { kind: 'open' }
  | { kind: 'bought' }
  | { kind: 'members' }
  /** Follower-gated, for someone who neither follows nor is a member. */
  | { kind: 'followers' }
  | { kind: 'price'; cents: number };

export interface TakesItem extends ContentAccessPolicyLike {
  id: string;
  includedInTierIds?: readonly string[] | null;
}

/** What one piece takes, for this person. */
export function takesOf(item: TakesItem, access: ForYouAccess): Takes {
  if (access.team) return { kind: 'open' };
  if (access.bought.includes(item.id)) return { kind: 'bought' };

  const kind = deriveContentAccessKind(item);
  const member = access.tierId !== null;
  const onItsPlan =
    member &&
    item.isTierGated === true &&
    (item.includedInTierIds ?? []).includes(access.tierId ?? '');

  if (kind === 'free') return { kind: 'open' };
  if (kind === 'followers') {
    if (access.following || member) return { kind: 'open' };
    return { kind: 'followers' };
  }
  if (onItsPlan) return { kind: 'open' };
  if (kind === 'paid' && (item.priceCents ?? 0) > 0) {
    return { kind: 'price', cents: item.priceCents ?? 0 };
  }
  return { kind: 'members' };
}

/**
 * What a portal takes: open once it is yours or you are a member (a portal
 * with no price is the membership's), else its price, else Members.
 */
export function portalTakesOf(
  portal: Pick<JourneyCardView, 'pageId' | 'priceCents'>,
  access: ForYouAccess,
  yours: ReadonlySet<string>
): Takes {
  if (access.team || yours.has(portal.pageId)) return { kind: 'open' };
  if (access.tierId !== null) return { kind: 'open' };
  if ((portal.priceCents ?? 0) > 0) {
    return { kind: 'price', cents: portal.priceCents ?? 0 };
  }
  return { kind: 'members' };
}

/** The words: the app's own messages, a price in pounds by its formatter. */
export function takesLabel(takes: Takes): string | null {
  switch (takes.kind) {
    case 'open':
      return null;
    case 'bought':
      return m.content_price_purchased();
    case 'members':
      return m.content_price_members();
    case 'followers':
      return m.content_price_followers();
    case 'price':
      return formatPrice(takes.cents);
  }
}

/**
 * What an open piece IS, for its card's foot (prototype H, kit/card.js
 * `foot`: "Free", "Free for followers", "Included with membership"): the
 * card still says what it is when it takes nothing. Null where it takes
 * something (the takes words say that) or was bought (the card says Bought).
 */
export function accessLineOf(
  item: TakesItem,
  access: ForYouAccess
): string | null {
  if (takesOf(item, access).kind !== 'open') return null;
  const kind = deriveContentAccessKind(item);
  if (kind === 'free') return m.content_price_free();
  if (kind === 'followers') return m.card_access_followers();
  return m.card_access_included();
}

/**
 * A piece card's props for what it takes. Bought goes through the card's own
 * badge (`purchased`: "Bought"); open takes nothing and its foot says what it
 * is (`accessLine`); else the words. With the access unread, nothing: a card
 * never guesses.
 */
export function cardTakes(
  item: TakesItem,
  read: ForYouRead<ForYouAccess>
): {
  takes?: string | null;
  purchased?: boolean;
  accessLine?: string | null;
  /** Still to buy: the card says Buy, not its kind's verb (prototype H). */
  buy?: true;
} {
  if (!read.ok) return { takes: null };
  const takes = takesOf(item, read.value);
  if (takes.kind === 'bought') return { purchased: true };
  return {
    takes: takesLabel(takes),
    accessLine: accessLineOf(item, read.value),
    ...(takes.kind === 'price' ? { buy: true as const } : {}),
  };
}

/** A pick's words: a portal's or a piece's; nothing with the access unread. */
export function pickTakes(
  pick: ForYouPick,
  read: ForYouRead<ForYouAccess>,
  yours: ReadonlySet<string>
): string | null {
  if (!read.ok) return null;
  return takesLabel(
    pick.kind === 'portal'
      ? portalTakesOf(pick.portal, read.value, yours)
      : takesOf(pick.piece, read.value)
  );
}
