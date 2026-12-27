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
import type { CardAccess } from '$lib/card-styles/card-model';
import type { PortalCardWords } from '$lib/components/journeys/journey-entry-card';
import type { JourneyCardView } from '$lib/page-builder';
import {
  type ContentAccessPolicyLike,
  deriveContentAccessKind,
} from '$lib/utils/content-access';
import { formatPrice } from '$lib/utils/format';
import * as m from '$paraglide/messages';
import { comesWithAPlan } from './comes-with-a-plan';
import { type ForYouPick, pieceKind } from './org';
import type { ForYouAccess, ForYouRead } from './types';
import { yoursIds } from './yours';

/** What a card says it takes: nothing (open), or the words for it. */
export type Takes =
  | { kind: 'open' }
  | { kind: 'bought' }
  | { kind: 'members' }
  /** Follower-gated, for someone who neither follows nor is a member. */
  | { kind: 'followers' }
  | { kind: 'price'; cents: number }
  /**
   * A portal with no price that no plan is known to include. It can be out
   * before anybody can have it, so nothing is said: "With membership" would
   * sell a plan for something the plan does not open.
   */
  | { kind: 'unsaid' };

export interface TakesItem extends ContentAccessPolicyLike {
  id: string;
  includedInTierIds?: readonly string[] | null;
}

/** Somebody we know nothing of: what is open to them is open to everyone. */
export const HOLDS_NOTHING: ForYouAccess = {
  team: false,
  tierId: null,
  following: false,
  bought: [],
};

/**
 * What one piece takes, for this person. Nothing, when a portal of theirs
 * opens it: its card would ask them for what they already have.
 */
export function takesOf(item: TakesItem, access: ForYouAccess): Takes {
  const alone = takesAlone(item, access);
  return alone.kind !== 'bought' && access.inPortals?.includes(item.id)
    ? { kind: 'open' }
    : alone;
}

/** What it takes by itself, whatever portals they are in. */
function takesAlone(item: TakesItem, access: ForYouAccess): Takes {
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

type PortalItem = Pick<
  JourneyCardView,
  'pageId' | 'courseId' | 'priceCents' | 'includedInTierIds'
>;

/** The person's plan opens this portal (a tier it is included in). */
const planIncludes = (portal: PortalItem, access: ForYouAccess) =>
  access.tierId !== null &&
  (portal.includedInTierIds ?? []).includes(access.tierId);

/**
 * What a portal takes, by the rules a piece gets (Codex-4mxee.6): open to
 * the team and once you are in it; Bought once bought (`bought` carries the
 * courses bought, as it carries the pieces); open to a member whose plan
 * includes it, priced or not; else its price, or Members when only a plan
 * opens it. A member's plan never opens a portal it does not include, and one
 * that no plan includes is not the membership's for having no price: unsaid.
 */
export function portalTakesOf(
  portal: PortalItem,
  access: ForYouAccess,
  yours: ReadonlySet<string>
): Takes {
  if (access.team || yours.has(portal.pageId)) return { kind: 'open' };
  if (access.bought.includes(portal.courseId)) return { kind: 'bought' };
  if (planIncludes(portal, access)) return { kind: 'open' };
  if ((portal.priceCents ?? 0) > 0) {
    return { kind: 'price', cents: portal.priceCents ?? 0 };
  }
  return comesWithAPlan(portal) ? { kind: 'members' } : { kind: 'unsaid' };
}

/** What opens a portal that takes nothing: "Included with membership". */
export function portalAccessLineOf(
  portal: PortalItem,
  access: ForYouAccess,
  yours: ReadonlySet<string>
): string | null {
  if (access.team || yours.has(portal.pageId)) return null;
  return portalTakesOf(portal, access, yours).kind === 'open' &&
    planIncludes(portal, access)
    ? m.card_access_included()
    : null;
}

/** Which portals are theirs, as it was read. */
type YoursRead = ForYouRead<readonly { pageId: string }[]>;

/** Not known, so not said: left out, a card would read the portal's own price. */
const NOT_SAID: PortalCardWords = {
  priceCents: null,
  membershipLabel: null,
  accessLabel: null,
};

/**
 * A portal card's words for this person, as the journey card reads them:
 * a price, Members, or (open) Bought or the included line. Where what opens
 * it or which are theirs could not be read, nothing: it may be one they have,
 * and nobody is shown a price for that (Codex-3p1wp). So it takes the reads
 * themselves: a list that failed looks like an empty one once it is a set.
 */
export function portalCardWords(
  portal: PortalItem,
  accessRead: ForYouRead<ForYouAccess>,
  yoursRead: YoursRead
): PortalCardWords {
  if (!accessRead.ok || !yoursRead.ok) return NOT_SAID;
  const access = accessRead.value;
  const yours = yoursIds(yoursRead);
  const takes = portalTakesOf(portal, access, yours);
  if (takes.kind === 'price') {
    return {
      priceCents: takes.cents,
      membershipLabel: null,
      accessLabel: null,
    };
  }
  if (takes.kind === 'unsaid') return NOT_SAID;
  if (takes.kind === 'members' || takes.kind === 'followers') {
    return {
      priceCents: null,
      membershipLabel: takesLabel(takes),
      accessLabel: null,
    };
  }
  if (takes.kind === 'bought') {
    return {
      priceCents: null,
      membershipLabel: null,
      accessLabel: takesLabel(takes),
    };
  }
  const included = portalAccessLineOf(portal, access, yours);
  return {
    priceCents: null,
    membershipLabel: null,
    accessLabel: included,
    ...(included ? { included: true } : {}),
  };
}

/** The words: the app's own messages, a price in pounds by its formatter. */
export function takesLabel(takes: Takes): string | null {
  switch (takes.kind) {
    case 'open':
    case 'unsaid':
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
  // Open to them by a portal alone: "Included with membership" would be wrong.
  if (takesAlone(item, access).kind !== 'open') return m.card_access_portal();
  const kind = deriveContentAccessKind(item);
  if (kind === 'free') return m.content_price_free();
  if (kind === 'followers') return m.card_access_followers();
  return m.card_access_included();
}

/** What opens an open piece, as prototype H's card has it (`d.access`). */
function openAccessOf(item: TakesItem): CardAccess {
  const kind = deriveContentAccessKind(item);
  if (kind === 'free') return 'free';
  if (kind === 'followers') return 'followers';
  return 'members';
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
  /** With `accessLine`: what opens it (H's `d.access`), for the card's style. */
  openAccess?: CardAccess;
  /** Still to buy: the card says Buy, not its kind's verb (prototype H). */
  buy?: true;
} {
  if (!read.ok) return { takes: null };
  const takes = takesOf(item, read.value);
  if (takes.kind === 'bought') return { purchased: true };
  const accessLine = accessLineOf(item, read.value);
  return {
    takes: takesLabel(takes),
    accessLine,
    ...(accessLine ? { openAccess: openAccessOf(item) } : {}),
    ...(takes.kind === 'price' ? { buy: true as const } : {}),
  };
}

/** A pick's line, and the button it gets instead of its verb (null: its verb). */
export interface PickWords {
  line: string | null;
  cta: string | null;
  /** Still to buy: the line gets a lock, as H's does. */
  locked: boolean;
  /** Open to this person (free, bought, or on their plan): it can play here. */
  open: boolean;
}

/**
 * A pick's line and button for this person (prototype H, kit/feature.js
 * `action`): still to buy, it says what it is ("A single purchase", "A
 * guided path") and its button "Buy for £12.00", so the price is never shown
 * beside Watch; otherwise its line is {@link pickTakes} and it keeps its verb.
 * Nothing with the access unread.
 */
export function pickWords(
  pick: ForYouPick,
  read: ForYouRead<ForYouAccess>,
  yoursRead: YoursRead
): PickWords | null {
  if (!read.ok || (pick.kind === 'portal' && !yoursRead.ok)) return null;
  const yours = yoursIds(yoursRead);
  const takes =
    pick.kind === 'portal'
      ? portalTakesOf(pick.portal, read.value, yours)
      : takesOf(pick.piece, read.value);
  if (takes.kind === 'price') {
    return {
      line:
        pick.kind === 'portal'
          ? m.for_you_pick_guided()
          : m.for_you_pick_single(),
      cta: m.card_cta_buy_for({ price: formatPrice(takes.cents) }),
      locked: true,
      open: false,
    };
  }
  return {
    line: pickTakes(pick, read, yours),
    cta: null,
    locked: false,
    open: takes.kind === 'open' || takes.kind === 'bought',
  };
}

/** What a pick's verb does: plays it here, goes to buy it, or opens its page. */
export type PickVerb = 'play' | 'buy' | 'page';

/**
 * Picked's verb is its own button (Codex-4mxee.10.6; prototype H,
 * kit/feature.js `action`): a film or recording open to you plays where you
 * are ("Watch now", "Listen now"), where the page hosts the player; a piece
 * still to buy goes to buy ("Buy for £6"). Anything else (an article, a
 * portal, one that takes something, the access unread) is the card's own
 * page, as the rest of the card is.
 */
export function pickVerb(
  pick: ForYouPick,
  words: PickWords | null,
  playsHere: boolean
): PickVerb {
  if (!words || pick.kind !== 'piece') return 'page';
  if (words.locked) return 'buy';
  const kind = pieceKind(pick.piece);
  return words.open && playsHere && (kind === 'video' || kind === 'audio')
    ? 'play'
    : 'page';
}

/** A pick's words: a portal's or a piece's; nothing with the access unread. */
export function pickTakes(
  pick: ForYouPick,
  read: ForYouRead<ForYouAccess>,
  yours: ReadonlySet<string>
): string | null {
  if (!read.ok) return null;
  if (pick.kind === 'portal') {
    // Taking nothing, it says what opens it ("Included with membership"), as
    // H's Picked does; a card never prices what the plan includes.
    return (
      takesLabel(portalTakesOf(pick.portal, read.value, yours)) ??
      portalAccessLineOf(pick.portal, read.value, yours)
    );
  }
  return takesLabel(takesOf(pick.piece, read.value));
}
