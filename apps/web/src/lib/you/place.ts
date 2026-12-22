/**
 * The You page's "Your place at <org>" (Codex-4mxee.10.5; prototype H,
 * kit/app.js `viewYou`): three rungs, each ticked or not, in H's order and
 * words.
 *
 * 1. Follow: what following opens here (free pieces and followers' pieces).
 * 2. Own: what you bought here (pieces and portals), or the cheapest to buy.
 * 3. Member: a membership that opens everything, or the cheapest plan.
 *
 * A rung with no way onto it is left out (nothing to buy and nothing owned;
 * no plan on sale), so the page never offers what cannot be had. The team
 * (no membership of its own) has everything, as a member does.
 */
import type { ForYouRead } from '$lib/for-you/types';
import type { Piece } from '$lib/kinds/filters';
import { formatPrice, formatSentenceDate } from '$lib/utils/format';
import * as m from '$paraglide/messages';

export interface YouPlace {
  following: boolean;
  /** Pieces open to anyone who follows: free, or for followers. */
  freeCount: number;
  /** Things bought here: pieces and portals. */
  owned: number;
  /** The cheapest single piece or portal on sale, or null. */
  cheapestCents: number | null;
  /** An access-granting membership. */
  member: boolean;
  /**
   * Where that membership stands (Codex-4mxee.10.7, home-you U1): it renews,
   * it ends on `endsOn` (cancelled), or a payment is due. Null when not a
   * member.
   */
  standing: 'renews' | 'ends' | 'due' | null;
  /** ISO: when a cancelled membership ends. */
  endsOn: string | null;
  /** On the org's team, with no membership of their own. */
  team: boolean;
  /** The cheapest plan's monthly price, or null with no plan on sale. */
  fromMonthlyCents: number | null;
}

/** What the You page's load hands the page. */
export interface YouPageData {
  /** Awaited, settled: a failure keeps the box and says so. */
  place: ForYouRead<YouPlace>;
}

export interface YouPlaceInput {
  following: boolean;
  member: boolean;
  /** The membership's row, as For you's viewer read has it. */
  membership?: {
    status: string;
    cancelAtPeriodEnd: boolean;
    currentPeriodEnd: string | null;
  } | null;
  team: boolean;
  tiers: readonly { priceMonthly: number }[];
  /** What this person bought, anywhere: pieces' ids and portals' course ids. */
  bought: readonly string[];
  /** The org's published pieces. */
  pieces: readonly Piece[];
  /** The org's published portals. */
  portals: readonly { courseId: string; priceCents: number | null }[];
}

const cheapest = (
  prices: readonly (number | null | undefined)[]
): number | null => {
  const known = prices.filter(
    (price): price is number => typeof price === 'number'
  );
  return known.length > 0 ? Math.min(...known) : null;
};

export function placeOf(input: YouPlaceInput): YouPlace {
  const here = new Set([
    ...input.pieces.map((piece) => piece.id),
    ...input.portals.map((portal) => portal.courseId),
  ]);
  return {
    following: input.following,
    freeCount: input.pieces.filter(
      (piece) => piece.isFree || piece.isFollowerGated
    ).length,
    owned: new Set(input.bought.filter((id) => here.has(id))).size,
    cheapestCents: cheapest([
      ...input.pieces
        .filter((piece) => piece.isPurchasable)
        .map((piece) => piece.priceCents),
      ...input.portals.map((portal) => portal.priceCents),
    ]),
    member: input.member,
    standing: !input.member
      ? null
      : input.membership?.status === 'past_due'
        ? 'due'
        : input.membership?.cancelAtPeriodEnd
          ? 'ends'
          : 'renews',
    endsOn:
      input.member && input.membership?.cancelAtPeriodEnd
        ? (input.membership.currentPeriodEnd ?? null)
        : null,
    team: input.team,
    fromMonthlyCents: cheapest(input.tiers.map((tier) => tier.priceMonthly)),
  };
}

/** Small counts in words, as H says them ("Eleven free pieces"); digits past twelve. */
export function spelled(count: number): string {
  return m.you_numbers().split('|')[count] ?? String(count);
}

const capital = (words: string) =>
  words.charAt(0).toUpperCase() + words.slice(1);

export interface YouRung {
  id: 'follow' | 'own' | 'member';
  on: boolean;
  head: string;
  text: string;
  /** Carries "See membership" (H `data-act="offer"`). */
  offer: boolean;
  /**
   * A member's: carries "Your membership" (home-you U1), the brand's button
   * while a payment is due.
   */
  manage?: 'quiet' | 'primary';
}

export function rungsOf(place: YouPlace, orgName: string): YouRung[] {
  const free = capital(spelled(place.freeCount));
  const rungs: YouRung[] = [
    place.following
      ? {
          id: 'follow',
          on: true,
          head: m.you_follow(),
          text:
            place.freeCount === 1
              ? m.you_follow_line_one({ count: free })
              : m.you_follow_line({ count: free }),
          offer: false,
        }
      : {
          id: 'follow',
          on: false,
          head: m.you_follow_off({ org: orgName }),
          text:
            place.freeCount === 1
              ? m.you_follow_off_line_one({ count: free })
              : m.you_follow_off_line({ count: free }),
          offer: false,
        },
  ];

  if (place.owned > 0) {
    rungs.push({
      id: 'own',
      on: true,
      head:
        place.owned === 1
          ? m.you_own_one({ count: spelled(1) })
          : m.you_own({ count: spelled(place.owned) }),
      text: m.you_own_line(),
      offer: false,
    });
  } else if (place.cheapestCents !== null) {
    rungs.push({
      id: 'own',
      on: false,
      head: m.you_buy(),
      text: m.you_buy_line({ price: formatPrice(place.cheapestCents) }),
      offer: false,
    });
  }

  if (place.member) {
    const ends =
      place.standing === 'ends' && place.endsOn
        ? formatSentenceDate(place.endsOn)
        : null;
    rungs.push({
      id: 'member',
      on: true,
      head: ends ? m.you_member_until({ date: ends }) : m.you_member(),
      text: ends
        ? m.you_member_ends_line({ date: ends })
        : place.standing === 'due'
          ? m.you_member_due_line()
          : m.you_member_line(),
      offer: false,
      manage: place.standing === 'due' ? 'primary' : 'quiet',
    });
  } else if (place.team) {
    rungs.push({
      id: 'member',
      on: true,
      head: m.you_team(),
      text: m.you_member_line(),
      offer: false,
    });
  } else if (place.fromMonthlyCents !== null) {
    rungs.push({
      id: 'member',
      on: false,
      head: m.you_become_member(),
      text: m.you_become_member_line({
        price: formatPrice(place.fromMonthlyCents),
      }),
      offer: true,
    });
  }
  return rungs;
}

/**
 * The install row's line: the icon is named only when the org's logo serves
 * as one (`$lib/org-app/app-icon`); otherwise the platform's icon stands in,
 * and the line says only what is true, the org's own name.
 */
export function installLine(org: string, ownIcon: boolean): string {
  return ownIcon
    ? m.you_install_line({ org })
    : m.you_install_line_name({ org });
}
