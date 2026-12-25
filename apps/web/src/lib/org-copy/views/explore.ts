/**
 * Everything the org has, for the look's Explore and its kinds, from the
 * org's sets (see `./common`). Nothing here is another read.
 *
 * `/explore` is not a place the frame waits for, so on a first page its sets
 * are on their way; on a move, and on a kind's own page, they are held. Each
 * part is a value when it is held, and a promise that never rejects when not.
 * A part that never came is a failed read, never an empty one.
 */
import type { TopicItem } from '$lib/components/topic/topic-card.types';
import type {
  ForYouAccess,
  ForYouPortal,
  ForYouRead,
} from '$lib/for-you/types';
import type { PieceType } from '$lib/kinds/filters';
import type { TopicPerson, TopicPortal } from '$lib/topics/page';
import type { ContinueWatchingItem } from '$lib/utils/continue-watching';
import type { PlaceSets } from '../place-sets';
import type {
  OrgActivity,
  OrgCatalogue,
  OrgStanding,
  PiecesRead,
} from '../sets';
import { accessOf, FAILED } from './common';

type Coming<T> = T | Promise<T>;

/** What the page is made from: it stands when these are in. */
export interface ExploreShelves {
  /** Each kind by itself: one that was not read says so, and the others stand. */
  kinds: Record<PieceType, PiecesRead>;
  topics: ForYouRead<TopicItem[]>;
  people: readonly TopicPerson[];
  access: ForYouRead<ForYouAccess>;
}

export interface ExploreData {
  shelves: Coming<ExploreShelves>;
  portals: Coming<ForYouRead<TopicPortal[]>>;
  /** The portals this person is in. */
  yours: Coming<ForYouRead<ForYouPortal[]>>;
  underWay: Coming<ForYouRead<ContinueWatchingItem[]>>;
}

const NOT_READ: ExploreShelves['kinds'] = {
  video: { ok: false },
  audio: { ok: false },
  written: { ok: false },
};

const underWayOf = (
  activity: OrgActivity | undefined
): ForYouRead<ContinueWatchingItem[]> =>
  activity?.underWay?.ok
    ? { ok: true, value: activity.underWay.value.items }
    : FAILED;

/** Asked the first time it is wanted, and only then. One that fails is not there. */
function once<T>(ask: () => Promise<T>): () => Promise<T | undefined> {
  let asked: Promise<T | undefined> | null = null;
  return () => {
    if (!asked) asked = ask().catch(() => undefined);
    return asked;
  };
}

/** @param following - A follow pressed since the sets were read. */
export function exploreOf(sets: PlaceSets, following?: boolean): ExploreData {
  const catalogue = sets.now('catalogue');
  const standing = sets.now('standing');
  const activity = sets.now('activity');

  // Each set is asked for once, however many of its parts are wanted.
  const restOfCatalogue = once(() => sets.later('catalogue'));
  const restOfActivity = once(() => sets.later('activity'));
  const restOfStanding = once(() => sets.later('standing'));

  const shelvesOf = (
    all: OrgCatalogue | undefined,
    mine: ForYouRead<OrgStanding> | undefined
  ): ExploreShelves => ({
    kinds: all?.kinds ?? NOT_READ,
    topics: all?.topics ?? FAILED,
    people: all?.people?.ok ? all.people.value : [],
    access: accessOf(mine, following),
  });

  return {
    shelves:
      catalogue?.kinds && catalogue.topics && standing
        ? shelvesOf(catalogue, standing)
        : Promise.all([restOfCatalogue(), restOfStanding()]).then(
            ([all, mine]) => shelvesOf(all, mine)
          ),
    portals:
      catalogue?.portals ??
      restOfCatalogue().then((all) => all?.portals ?? FAILED),
    yours:
      activity?.yours ?? restOfActivity().then((all) => all?.yours ?? FAILED),
    underWay: activity?.underWay
      ? underWayOf(activity)
      : restOfActivity().then(underWayOf),
  };
}
