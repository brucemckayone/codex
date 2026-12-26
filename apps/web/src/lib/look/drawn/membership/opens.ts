/**
 * What Membership reads of the space to say what a plan opens: the frame's
 * sets, held already after any move inside it, else as they stream in.
 * Nothing of its own is asked of the server.
 */

import { portalTakesOf, type Takes, takesOf } from '$lib/for-you/takes';
import type {
  ForYouAccess,
  ForYouPortal,
  ForYouRead,
} from '$lib/for-you/types';
import type { PlaceSets } from '$lib/org-copy/place-sets';
import type { OrgCatalogue, OrgStanding } from '$lib/org-copy/sets';
import { formatPriceSaid } from '$lib/utils/format';
import * as m from '$paraglide/messages';
import { countedWords, planHolds } from '../plan-holds';
import { capital } from '../say';

/** Each is undefined when it was not read. */
export interface OpensReads {
  catalogue: OrgCatalogue | undefined;
  standing: ForYouRead<OrgStanding> | undefined;
}

export function opensReads(sets: PlaceSets): OpensReads | Promise<OpensReads> {
  const catalogue = sets.now('catalogue');
  const standing = sets.now('standing');
  if (catalogue?.kinds && catalogue.portals && standing) {
    return { catalogue, standing };
  }
  return Promise.all([sets.later('catalogue'), sets.later('standing')]).then(
    ([c, s]) => ({ catalogue: c, standing: s })
  );
}

/**
 * The portals they are in, for how far they are in each. It is the last of
 * what streams, so the list never waits for it. Null when it was not read:
 * then any portal may be one of theirs.
 */
export async function theirPortals(
  sets: PlaceSets
): Promise<ForYouPortal[] | null> {
  const held =
    sets.now('activity')?.yours ?? (await sets.later('activity'))?.yours;
  return held?.ok ? held.value : null;
}

/**
 * The other way to have what a plan opens: its own price, to keep. It is what
 * the app says the thing takes of them WITHOUT a plan (`$lib/for-you/takes`),
 * so it is asked of nobody who bought it, is on the team, or has it in a
 * portal of theirs. Null too where what they hold was not read.
 */
const withoutPlan = (access: ForYouAccess): ForYouAccess => ({
  ...access,
  tierId: null,
});
const orKeep = (takes: Takes): string | null =>
  takes.kind === 'price'
    ? m.drawn_mb_or_keep({ price: formatPriceSaid(takes.cents) })
    : null;

export const keepPiece = (
  piece: Parameters<typeof takesOf>[0],
  access: ForYouRead<ForYouAccess>
): string | null =>
  access.ok ? orKeep(takesOf(piece, withoutPlan(access.value))) : null;

/** A portal's, once theirs were read: one of theirs, open or held back, is asked nothing for. */
export const keepPortal = (
  portal: Parameters<typeof portalTakesOf>[0],
  access: ForYouRead<ForYouAccess>,
  yours: readonly ForYouPortal[] | null
): string | null =>
  access.ok && yours
    ? orKeep(
        portalTakesOf(
          portal,
          withoutPlan(access.value),
          new Set(yours.map((mine) => mine.pageId))
        )
      )
    : null;

/** Free once they follow: how many; null when it is not known for certain. */
export function freeCount(catalogue: OrgCatalogue | undefined): number | null {
  const reads = Object.values(catalogue?.kinds ?? {});
  if (reads.length === 0) return null;
  let count = 0;
  for (const read of reads) {
    if (!read.ok || read.capped) return null;
    count += read.pieces.filter(
      (piece) => piece.isFree || piece.isFollowerGated
    ).length;
  }
  return count;
}

/** "Six pieces and three portals"; empty when it is not known, or is nothing. */
export function heldOf(
  catalogue: OrgCatalogue | undefined,
  tierId: string
): string {
  const holds = planHolds(catalogue, tierId);
  return holds?.whole
    ? countedWords(holds.pieces.length, holds.portals.length)
    : '';
}

/** What a member's plan opens, and what is free beside it. */
export function memberLead(
  catalogue: OrgCatalogue | undefined,
  tierId: string
): string {
  const held = heldOf(catalogue, tierId);
  const free = freeCount(catalogue);
  return [
    held && m.drawn_mb_opens_say({ held: capital(held) }),
    held &&
      !!free &&
      (free === 1
        ? m.drawn_mb_opens_free_one()
        : m.drawn_mb_opens_free({ count: String(free) })),
  ]
    .filter(Boolean)
    .join(' ');
}
