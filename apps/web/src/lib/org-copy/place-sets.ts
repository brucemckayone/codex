/**
 * How a local-first place reaches the org's sets (Org Home part 10.10,
 * Codex-4mxee.10.10), on 10.9's pattern: the browser's copy once it has one,
 * else the parts the frame brought for this first page, else the parts the
 * frame is still streaming.
 *
 * - A place's load calls `ensureDrawn` (`./ensure-drawn`) before it draws:
 *   the parts its first page is drawn from are then in the copy.
 * - A place's page reads `placeSets`: `now` for a set its first page is
 *   drawn from (each part the copy's, else the frame's: the frame brings the
 *   parts a place draws, so a set may be held in part), `later` for one it
 *   streams (a promise of the WHOLE set, as the place's old server load
 *   streamed it; already settled on a move, so the page draws it with no
 *   wait). Read inside `$derived`, so a refresh of the copy redraws the
 *   place in place.
 */
import { browser } from '$app/environment';
import { orgCopy } from './org-copy.svelte';
import { isWholeSet } from './parts';
import type { OrgSetName, OrgSets, SomeSets } from './sets';

type Sets = Partial<Pick<OrgSets, 'catalogue' | 'standing' | 'activity'>>;

/** What the frame hands a place: the awaited parts, and the streamed ones. */
export interface FrameSets {
  sets: SomeSets | null;
  setsLater: Promise<SomeSets | null> | null;
}

export interface PlaceSets {
  /** A set the place's first page is drawn from: each part the copy's, else the frame's. */
  now<K extends OrgSetName>(name: K): Sets[K];
  /** A set the place streams, whole: settled at once when held, else when the rest lands. */
  later<K extends OrgSetName>(name: K): Promise<Sets[K]>;
}

/** Two reads of one set: each part the first's, else the second's. */
function overlay<K extends OrgSetName>(
  name: K,
  first: Sets[K],
  second: Sets[K]
): Sets[K] {
  if (first === undefined) return second;
  if (second === undefined || name === 'standing') return first;
  const parts = { ...(second as object) } as Record<string, unknown>;
  for (const [part, value] of Object.entries(first as object)) {
    if (value !== undefined) parts[part] = value;
  }
  return parts as Sets[K];
}

/** The sets a place reads, for this org. Reactive in the browser (the copy is). */
export function placeSets(
  org: { id: string; slug: string },
  frame: FrameSets
): PlaceSets {
  const held = browser ? orgCopy.sets(org.id) : null;
  const now = <K extends OrgSetName>(name: K): Sets[K] =>
    overlay(name, held?.[name] as Sets[K], frame.sets?.[name] as Sets[K]);
  return {
    now,
    later(name) {
      const value = now(name);
      if (isWholeSet(name, value)) return Promise.resolve(value);
      if (frame.setsLater) {
        return frame.setsLater.then(
          (sets) => overlay(name, value, sets?.[name] as typeof value),
          () => value
        );
      }
      // Nothing holds the rest and nothing is on its way: ask once.
      if (!browser) return Promise.resolve(value);
      // Not in this breath: a place works its view out inside `$derived`,
      // where no state may change, and Kit counts a command in state as it is
      // sent. Asked there it threw, and the page was left empty (the studio
      // opened first, then the space in the same tab).
      return Promise.resolve()
        .then(() => orgCopy.refresh({ id: org.id, slug: org.slug }, [name]))
        .then(() =>
          overlay(name, orgCopy.sets(org.id)?.[name] as typeof value, value)
        );
    },
  };
}
