/**
 * What the share drawer says. How they would get it is said for the OTHER
 * person, so as for a stranger, whatever the one who shares it holds here: a
 * member's "open" is nobody else's.
 */
import { HOLDS_NOTHING, portalTakesOf, takesOf } from '$lib/for-you/takes';
import { formatPriceSaid } from '$lib/utils/format';
import * as m from '$paraglide/messages';
import { numberWord } from '../say';
import type { Shared } from './shared';

const WHAT = {
  video: m.drawn_share_film,
  audio: m.drawn_share_recording,
  written: m.drawn_share_read,
  portal: m.drawn_share_portal,
  topic: m.drawn_share_topic,
} as const;

/** "film", "portal": for the middle of a sentence. */
export const whatWord = (kind: Shared['kind']): string => WHAT[kind]();

/** How long a line may be: two lines of the card. */
const LINE = 120;

/** The first sentence of what is said of it, or as much of that as fits. */
export function lineOf(about: string | null): string | null {
  const all = about?.replace(/\s+/g, ' ').trim();
  if (!all) return null;
  const first = /^.*?[.!?](?=\s|$)/.exec(all)?.[0] ?? all;
  if (first.length <= LINE) return first;
  return `${first.slice(0, LINE - 4).replace(/[\s,;:]+\S*$/, '')}…`;
}

/** How the other person would get it. */
export function howForThem(shared: Shared): string {
  if (shared.kind === 'topic') {
    return shared.pieces > 1
      ? m.drawn_share_topic_all({ count: numberWord(shared.pieces) })
      : m.drawn_share_open();
  }
  const how = takesWords(shared);
  if (how === 'open') return m.drawn_share_open();
  return how ? `${m.drawn_share_page()} ${how}` : m.drawn_share_page();
}

/** A sentence of what it takes, `open` for nothing, null where nothing here would open it. */
function takesWords(shared: Exclude<Shared, { kind: 'topic' }>): string | null {
  const what = whatWord(shared.kind);
  if (shared.kind === 'portal') {
    const { portal } = shared;
    if (!portal) return null;
    return inWords(
      portalTakesOf(portal, HOLDS_NOTHING, new Set()),
      (portal.includedInTierIds ?? []).length > 0,
      what
    );
  }
  const { piece } = shared;
  if (piece.isTeamOnly) return m.drawn_share_how_team({ what });
  if (piece.courseOnly) return m.drawn_share_how_portal({ what });
  const takes = takesOf(piece, HOLDS_NOTHING);
  if (takes.kind === 'open') {
    // The words of a free read are anybody's. A film or a recording plays for
    // a person: a stranger joins first.
    return shared.kind === 'written'
      ? 'open'
      : m.drawn_share_how_join({ what });
  }
  return inWords(
    takes,
    piece.isTierGated === true && piece.includedInTierIds?.length !== 0,
    what
  );
}

function inWords(
  takes: ReturnType<typeof takesOf>,
  onPlan: boolean,
  what: string
): string | null {
  switch (takes.kind) {
    case 'followers':
      return m.drawn_share_how_join({ what });
    case 'members':
      return onPlan ? m.drawn_share_how_member({ what }) : null;
    case 'price': {
      const price = formatPriceSaid(takes.cents);
      return onPlan
        ? m.drawn_share_how_either({ what, price })
        : m.drawn_share_how_keep({ what, price });
    }
    default:
      return null;
  }
}
