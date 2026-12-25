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
  /** How it is had; null when it is open, theirs, or not known. */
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
  const goingOn = [
    ...theirs.filter((portal) => portal.path?.next),
    ...theirs.filter((portal) => !portal.path?.next),
  ].slice(0, MINE);
  const others = portals
    .filter((portal) => !ids.has(portal.pageId))
    .map((portal) => ({ portal, ...howPortal(portal, access, ids) }));
  return [
    ...goingOn.map((mine) => ({ portal: mine, mine, how: null })),
    ...[
      ...others.filter(({ open }) => open),
      ...others.filter(({ open }) => !open),
    ].map(({ portal, words }) => ({ portal, mine: null, how: words })),
  ].slice(0, ROW);
}
