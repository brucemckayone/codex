/**
 * The portals on Explore's row: the ones this person is on their way
 * through, then the ones that are open to them, then the rest. Pure.
 */
import type {
  ForYouAccess,
  ForYouPortal,
  ForYouRead,
} from '$lib/for-you/types';
import { portalsInOrder } from '$lib/for-you/yours';
import type { TopicPortal } from '$lib/topics/page';
import { howPortal } from '../say';
import { ROW } from './order';

export interface Door {
  portal: TopicPortal;
  /** How far they are, where it is theirs. */
  mine: ForYouPortal | null;
  /**
   * How it is had; null when it is open, theirs, or not known. Theirs not
   * read, it may be one they have: nothing is asked for it.
   */
  how: string | null;
}

/** No more than this many of theirs: the row is for what there is. */
const MINE = 4;

export function doorsOf(
  portals: readonly TopicPortal[],
  yours: ForYouRead<ForYouPortal[]>,
  access: ForYouRead<ForYouAccess>
): Door[] {
  const theirs = yours.ok ? portalsInOrder(yours.value) : [];
  const ids = new Set(theirs.map((portal) => portal.pageId));
  const others = portals
    .filter((portal) => !ids.has(portal.pageId))
    .map((portal) => ({ portal, ...howPortal(portal, access, ids) }));
  return [
    // In their order: under way, not begun, finished.
    ...theirs.slice(0, MINE).map((mine) => ({ portal: mine, mine, how: null })),
    ...[
      ...others.filter(({ open }) => open),
      ...others.filter(({ open }) => !open),
    ].map(({ portal, words }) => ({
      portal,
      mine: null,
      how: yours.ok ? words : null,
    })),
  ].slice(0, ROW);
}
