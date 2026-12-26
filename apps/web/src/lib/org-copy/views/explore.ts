/**
 * Everything the org has, for the look's Explore and its kinds, from the
 * org's sets (see `./common`). Nothing here is another read.
 *
 * `/explore` is not a place the frame waits for, so on a first page its sets
 * are on their way; on a move, and on a kind's own page, they are held. Each
 * part is a value when it is held, and a promise that never rejects when not.
 * A part that never came is a failed read, never an empty one.
 *
 * NO READ KEEPS THE OTHERS WAITING. The frame's sets come in one piece, so on
 * a first page each part is asked for by itself too (`FirstReads`, `coming`).
 * Once they have had their time the page stands with those that are in, and
 * says of the others that they are on their way (`late`).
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
  /** Not in yet, and not waited for any longer. Each is `{ ok: false }` above until it is. */
  late?: readonly Late[];
}

export type Late = PieceType | 'topics' | 'standing';

/** Each part of a first page as a read of its own (`explore/inside.server.ts`). None rejects. */
export type FirstReads = Record<PieceType, Promise<PiecesRead>> & {
  topics: Promise<ForYouRead<TopicItem[]>>;
  portals: Promise<ForYouRead<TopicPortal[]>>;
  /** The frame's, where it hands it on by itself: who they are is never the page's to ask. */
  standing?: Promise<ForYouRead<OrgStanding>>;
};

/** What has come in of them, and whether they have had their time. */
export interface Arrived {
  in: { [K in keyof FirstReads]?: Awaited<FirstReads[K]> };
  waited: boolean;
}

export interface ExploreData {
  shelves: Coming<ExploreShelves>;
  portals: Coming<ForYouRead<TopicPortal[]>>;
  /** The portals this person is in. */
  yours: Coming<ForYouRead<ForYouPortal[]>>;
  underWay: Coming<ForYouRead<ContinueWatchingItem[]>>;
}

const KINDS = ['video', 'audio', 'written'] as const;

/** Of two answers to one question, the one that was read. */
const better = <T extends { ok: boolean }>(
  one: T | undefined,
  other: T | undefined
): T | undefined => (one?.ok ? one : other?.ok ? other : (one ?? other));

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

/**
 * @param following - A follow pressed since the sets were read.
 * @param arrived - What has come in of a first page's own reads (`../coming`).
 */
export function exploreOf(
  sets: PlaceSets,
  following?: boolean,
  { in: own, waited }: Arrived = { in: {}, waited: false }
): ExploreData {
  const catalogue = sets.now('catalogue');
  const standing = better(sets.now('standing'), own.standing);
  const activity = sets.now('activity');

  // Each set is asked for once, however many of its parts are wanted.
  const restOfCatalogue = once(() => sets.later('catalogue'));
  const restOfActivity = once(() => sets.later('activity'));
  const restOfStanding = once(() => sets.later('standing'));

  const shelvesOf = (
    all: OrgCatalogue | undefined,
    mine: ForYouRead<OrgStanding> | undefined
  ) => {
    const kinds = KINDS.map(
      (kind) => [kind, better(all?.kinds?.[kind], own[kind])] as const
    );
    const topics = better(all?.topics, own.topics);
    const late: Late[] = kinds.flatMap(([kind, read]) => (read ? [] : [kind]));
    if (!topics) late.push('topics');
    if (!mine) late.push('standing');
    const shelves: ExploreShelves = {
      kinds: Object.fromEntries(
        kinds.map(([kind, read]) => [kind, read ?? FAILED])
      ) as ExploreShelves['kinds'],
      topics: topics ?? FAILED,
      people: all?.people?.ok ? all.people.value : [],
      access: accessOf(mine, following),
    };
    return { shelves, late };
  };

  const now = shelvesOf(catalogue, standing);
  // With no kind in there is nothing to show yet.
  const standsWithout =
    waited && KINDS.some((kind) => !now.late.includes(kind));
  const portals = better(catalogue?.portals, own.portals);

  return {
    shelves:
      now.late.length === 0
        ? now.shelves
        : standsWithout
          ? { ...now.shelves, late: now.late }
          : // Whatever is still missing when they have all answered was not read.
            Promise.all([restOfCatalogue(), restOfStanding()]).then(
              ([all, mine]) => shelvesOf(all, better(mine, standing)).shelves
            ),
    portals: portals ?? restOfCatalogue().then((all) => all?.portals ?? FAILED),
    // Not in after its time: a portal is shown, and nothing said of its price.
    yours:
      activity?.yours ??
      (waited ? FAILED : restOfActivity().then((all) => all?.yours ?? FAILED)),
    underWay: activity?.underWay
      ? underWayOf(activity)
      : restOfActivity().then(underWayOf),
  };
}
