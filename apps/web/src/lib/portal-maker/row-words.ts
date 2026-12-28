/**
 * What a row of the portals list says, apart from how it is drawn.
 *
 * The list is where a creator sees which portal wants something, so each row
 * says one thing to do next and leads to the step where it is done. A portal
 * is made by its name alone, so most of what is unfinished is said here.
 */
import type {
  PortalChangedElsewhere,
  PortalNeed,
  PortalRow,
  PortalState,
} from '@codex/shared-types';
import * as m from '$paraglide/messages';

export type MakerStep =
  | 'about'
  | 'path'
  | 'page'
  | 'price'
  | 'publish'
  | 'people';

/** The one thing a row asks for: what, and the press that leads to it. */
export interface Want {
  text: string;
  act: string;
  step: MakerStep;
}

/** "at 14:05", and with its day when that isn't today. */
export function whenOf(iso: string, now = new Date()): string {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return '';
  const time = then.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
  if (then.toDateString() === now.toDateString())
    return m.portal_maker_when_time({ time });
  const day = then.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
  });
  return m.portal_maker_when_day({ day, time });
}

/** Who changed it somewhere else, how, and when. An account may be gone. */
export function staleWords({ did, by, at }: PortalChangedElsewhere): string {
  const when = whenOf(at);
  switch (did) {
    case 'published':
      return by
        ? m.portal_maker_stale_published_by({ name: by, when })
        : m.portal_maker_stale_published({ when });
    case 'discarded':
      return by
        ? m.portal_maker_stale_thrown_by({ name: by, when })
        : m.portal_maker_stale_thrown({ when });
    default:
      return by
        ? m.portal_maker_stale_by({ name: by, when })
        : m.portal_maker_stale({ when });
  }
}

export const portalHref = (id: string, step: MakerStep = 'path') =>
  `/studio/portals/${id}/${step}`;
/** Where it is said what it means, and pressed. One off sale has that first there. */
export const saleHref = ({
  id,
  state,
}: {
  id: string;
  state: PortalState;
}): string => `${portalHref(id, 'publish')}${state === 'off' ? '' : '#sale'}`;
export const deleteHref = (id: string) => `${portalHref(id, 'publish')}#delete`;

const STATES: Record<PortalState, () => string> = {
  live: () => m.portal_maker_state_live(),
  draft: () => m.portal_maker_state_draft(),
  off: () => m.portal_maker_state_off(),
};
export const stateWord = (state: PortalState) => STATES[state]();

type Sized = Pick<PortalRow, 'minutes' | 'practices'>;

export function sizeLine({ minutes, practices }: Sized): string {
  const stages = minutes.length;
  if (!stages) return m.portal_maker_row_no_stages();
  const of =
    stages === 1
      ? m.portal_maker_row_stages_one()
      : m.portal_maker_row_stages({ count: stages });
  if (!practices) return `${of}, ${m.portal_maker_row_no_practices()}`;
  const has =
    practices === 1
      ? m.portal_maker_row_practices_one()
      : m.portal_maker_row_practices({ count: practices });
  return `${of}, ${has}`;
}

/** What is missing, where it is put right, and what the press there is called. */
function said(need: PortalNeed, row: Sized): Want {
  if (need.startsWith('left:'))
    return {
      text: m.portal_maker_want_piece_out(),
      act: m.portal_maker_want_see(),
      step: 'path',
    };
  switch (need) {
    case 'name':
      return {
        text: m.portal_maker_want_name(),
        act: m.portal_maker_act_name(),
        step: 'about',
      };
    case 'practice':
      if (!row.minutes.length)
        return {
          text: m.portal_maker_want_first_stage(),
          act: m.portal_maker_act_stage(),
          step: 'path',
        };
      return {
        text: row.practices
          ? m.portal_maker_want_practice()
          : m.portal_maker_want_first_practice(),
        act: m.portal_maker_act_practice(),
        step: 'path',
      };
    case 'way_in':
      return {
        text: m.portal_maker_want_way_in(),
        act: m.portal_maker_act_price(),
        step: 'price',
      };
    case 'price':
    case 'plan':
    case 'plan_checkout':
      return {
        text: m.portal_maker_want_price(),
        act: m.portal_maker_act_price(),
        step: 'price',
      };
    case 'payouts':
    case 'payouts_space':
      return {
        text: m.portal_maker_want_payouts(),
        act: m.portal_maker_act_payouts(),
        step: 'price',
      };
    default:
      return {
        text: m.portal_maker_want_page(),
        act: m.portal_maker_act_page(),
        step: 'page',
      };
  }
}

const isGone = (need: PortalNeed) => need.startsWith('gone:');

const joined = (words: string[]) =>
  new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(words);

/**
 * The next thing a portal wants, or null when nothing does.
 *
 * Something deleted comes first: people inside a live portal meet the hole.
 * What a live portal would need for its next publish is said on that step, not
 * here, where it would read as if the portal were broken today.
 */
export function wantOf(row: PortalRow): Want | null {
  if (row.needs.some(isGone))
    return {
      text: m.portal_maker_want_gone(),
      act: m.portal_maker_want_see(),
      step: 'publish',
    };
  if (row.state === 'live') {
    if (!row.changes) return null;
    return {
      text:
        row.changes === 1
          ? m.portal_maker_want_changes_one()
          : m.portal_maker_want_changes({ count: row.changes }),
      act: m.portal_maker_want_review(),
      step: 'publish',
    };
  }
  if (row.state === 'off') return null;
  // Nothing else is worth doing to it before that.
  if (row.needs.includes('maker_left'))
    return {
      text: m.portal_maker_want_left(),
      act: m.portal_maker_want_see(),
      step: 'publish',
    };
  const needs = row.needs.map((need) => said(need, row));
  const [first] = needs;
  if (!first)
    return {
      text: m.portal_maker_want_ready(),
      act: m.portal_maker_want_look(),
      step: 'publish',
    };
  // Two fields its page asks for are one thing to say.
  const words = [...new Set(needs.map((need) => need.text))];
  return { ...first, text: m.portal_maker_want_needs({ what: joined(words) }) };
}

/** Said in the same place when it wants nothing. */
export function quietOf(row: PortalRow): string {
  if (row.state === 'off')
    return row.inside
      ? m.portal_maker_quiet_off()
      : m.portal_maker_quiet_off_nobody();
  return m.portal_maker_quiet_live();
}

/**
 * The line under the page's title. `earned` is the amount in words, null when
 * nothing was sold, and `undefined` while it isn't known or could not be read:
 * then nothing is said of money, for "nothing sold" would be a claim.
 */
export function sumLine(
  rows: readonly PortalRow[],
  earned: string | null | undefined
): string {
  const wants = rows.filter((row) => wantOf(row)).length;
  if (earned === undefined) {
    if (!wants) return '';
    return wants === 1
      ? m.portal_maker_list_wants_one()
      : m.portal_maker_list_wants({ count: wants });
  }
  const sum =
    earned === null
      ? m.portal_maker_list_sum_nothing()
      : m.portal_maker_list_sum_earned({ amount: earned });
  if (!wants) return m.portal_maker_list_sum({ sum });
  return wants === 1
    ? m.portal_maker_list_sum_wants_one({ sum })
    : m.portal_maker_list_sum_wants({ sum, count: wants });
}

/**
 * Live first, then what is being made, then what is over; the last changed
 * first in each. Never by what they earned: that arrives after the list, and
 * the rows would change places under somebody's finger.
 */
export function inOrder(rows: readonly PortalRow[]): PortalRow[] {
  const rank: Record<PortalState, number> = { live: 0, draft: 1, off: 2 };
  return [...rows].sort(
    (a, b) =>
      rank[a.state] - rank[b.state] || b.changedAt.localeCompare(a.changedAt)
  );
}

/** A length that isn't known, or a stage with nothing in it, still has its place. */
const LEAST = 3;

/** How a portal's length is drawn: its share of the longest, and each stage's part. */
export function scaleOf(row: PortalRow, longest: number) {
  const total = row.minutes.reduce<number>((sum, min) => sum + (min ?? 0), 0);
  return {
    share: longest > 0 ? Math.max(0.12, total / longest) : 1,
    parts: row.minutes.map((min) => Math.max(LEAST, min ?? 0)),
  };
}

export const longestOf = (rows: readonly PortalRow[]) =>
  Math.max(
    0,
    ...rows.map((row) =>
      row.minutes.reduce<number>((sum, min) => sum + (min ?? 0), 0)
    )
  );
