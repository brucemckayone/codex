/**
 * What somebody has here, in the drawn look's words: they have joined, they own,
 * they are a member, each with a tick, or an open ring where there is
 * something to say. Where they stand is the app's (`$lib/you/place`); the
 * counts and the names are from the same sets, and a number is said only when
 * the whole list was read.
 */

import type { PlaceSets } from '$lib/org-copy/place-sets';
import { piecesOf } from '$lib/org-copy/views/common';
import { formatPriceSaid, formatSentenceDate } from '$lib/utils/format';
import type { YouPlace } from '$lib/you/place';
import * as m from '$paraglide/messages';
import { countedWords, isWhole, namesOf, planHolds } from '../plan-holds';
import { capital, numberWord } from '../say';

export interface Have {
  id: 'follow' | 'own' | 'member';
  /** A tick; else an open ring. */
  on: boolean;
  head: string;
  text: string;
  go?: { href: string; label: string };
}

/** The facts the page has beside where they stand. */
export interface HaveMore {
  /** Every piece and portal was read, so what is counted is all of it. */
  whole: boolean;
  /** What they bought here, by name: pieces first. */
  bought: string[];
  /** Their plan, or the cheapest one on sale to somebody with none; what it opens. */
  plan: { name: string; pieces: number; portals: number } | null;
}

export function moreOf(sets: PlaceSets): HaveMore {
  const catalogue = sets.now('catalogue');
  const standing = sets.now('standing');
  const pieces = piecesOf(catalogue) ?? [];
  const portals = catalogue?.portals?.ok ? catalogue.portals.value : [];
  const held = standing?.ok ? standing.value : null;
  const bought = new Set(held?.bought);
  const mine = held?.membership;
  const plans = catalogue?.plans?.ok ? catalogue.plans.value : [];
  const cheapest = plans.reduce<(typeof plans)[number] | null>(
    (least, plan) =>
      least && least.priceMonthly <= plan.priceMonthly ? least : plan,
    null
  );
  const plan = mine
    ? { id: mine.tierId, name: mine.tierName }
    : cheapest && { id: cheapest.id, name: cheapest.name };
  const holds = plan && planHolds(catalogue, plan.id);
  /** To somebody not on it, what they bought is theirs already. */
  const more = (id: string) => !!mine || !bought.has(id);
  return {
    whole: isWhole(catalogue),
    bought: [
      ...pieces.filter((piece) => bought.has(piece.id)),
      ...portals.filter((portal) => bought.has(portal.courseId)),
    ].map((item) => item.title),
    plan: plan && {
      name: plan.name,
      pieces: holds?.pieces.filter((piece) => more(piece.id)).length ?? 0,
      portals: holds?.portals.filter((one) => more(one.courseId)).length ?? 0,
    },
  };
}

/** What the plan opens, in a sentence; empty when it is not known or is nothing. */
const heldWords = ({ whole, plan }: HaveMore): string =>
  whole && plan ? countedWords(plan.pieces, plan.portals) : '';

function followOf(place: YouPlace, whole: boolean, org: string): Have {
  const n = place.freeCount;
  const count = capital(numberWord(n));
  if (place.following) {
    return {
      id: 'follow',
      on: true,
      head: m.drawn_you_follow({ org }),
      text:
        n === 0
          ? m.drawn_you_follow_line_none()
          : !whole
            ? m.drawn_you_follow_line_many()
            : n === 1
              ? m.drawn_you_follow_line_one()
              : m.drawn_you_follow_line({ count }),
    };
  }
  return {
    id: 'follow',
    on: false,
    head: m.drawn_you_follow_off({ org }),
    text:
      n === 0
        ? ''
        : !whole
          ? m.drawn_you_follow_off_line_many()
          : n === 1
            ? m.drawn_you_follow_off_line_one()
            : m.drawn_you_follow_off_line({ count }),
  };
}

/** More names than this are a list, and the library has it. */
const NAMED = 3;

function ownOf(place: YouPlace, { bought }: HaveMore): Have | null {
  const { owned, cheapestCents } = place;
  if (owned > 0) {
    return {
      id: 'own',
      on: true,
      head:
        owned === 1
          ? m.drawn_you_own_one()
          : m.drawn_you_own({ count: numberWord(owned) }),
      text:
        bought.length === owned && owned <= NAMED
          ? m.drawn_you_own_named({ titles: namesOf(bought) })
          : m.you_own_line(),
      go:
        owned > 1
          ? { href: '/library?part=bought', label: m.drawn_you_own_see() }
          : undefined,
    };
  }
  // Nothing for sale and nothing bought: there is nothing to say.
  if (cheapestCents === null) return null;
  return {
    id: 'own',
    on: false,
    head: m.drawn_you_own_none(),
    text: m.drawn_you_own_none_line({ price: formatPriceSaid(cheapestCents) }),
  };
}

function memberOf(place: YouPlace, more: HaveMore): Have | null {
  const tier = more.plan?.name ?? '';
  const held = heldWords(more);
  if (place.member) {
    const yours = { href: '/membership', label: m.you_your_membership() };
    if (place.standing === 'due') {
      return {
        id: 'member',
        on: false,
        head: m.drawn_you_member_due(),
        text: m.drawn_you_member_due_line({ tier }),
        go: yours,
      };
    }
    if (place.standing === 'ends') {
      return {
        id: 'member',
        on: true,
        head: m.drawn_you_member_ends(),
        text: place.endsOn
          ? m.drawn_place_ending({
              tier,
              date: formatSentenceDate(place.endsOn),
            })
          : m.drawn_place_ending_plain({ tier }),
        go: yours,
      };
    }
    return {
      id: 'member',
      on: true,
      head: m.drawn_you_member(),
      text: held
        ? m.drawn_you_member_line({ tier, held })
        : m.drawn_you_member_line_plain({ tier }),
      go: yours,
    };
  }
  if (place.team) {
    return {
      id: 'member',
      on: true,
      head: m.drawn_you_team(),
      text: m.drawn_you_team_line(),
    };
  }
  // No plan on sale: never an offer of what cannot be had.
  if (place.fromMonthlyCents === null) return null;
  const price = formatPriceSaid(place.fromMonthlyCents);
  return {
    id: 'member',
    on: false,
    head: m.drawn_you_member_none(),
    text: held
      ? m.drawn_you_member_none_line({ tier, held, price })
      : m.drawn_you_member_none_line_plain({ tier, price }),
    go: { href: '/membership', label: m.drawn_you_member_see({ tier }) },
  };
}

/** What they have here, the largest first, as the prototype orders it. */
export function haveOf(place: YouPlace, more: HaveMore, org: string): Have[] {
  const all = [
    memberOf(place, more),
    ownOf(place, more),
    followOf(place, more.whole, org),
  ]
    .filter((one): one is Have => one !== null)
    // Everything is open to the team: nothing is left to say of the rest.
    .filter((one) => one.on || place.member || !place.team);
  // What is not theirs goes last; a payment that needs them stays first.
  const later = (one: Have) =>
    !one.on && !(one.id === 'member' && place.member);
  return [...all.filter((one) => !later(one)), ...all.filter(later)];
}
