/**
 * How a local-first place reaches the org's sets (Org Home part 10.10,
 * Codex-4mxee.10.10), on 10.9's pattern: the browser's copy once it has one,
 * else the sets the frame brought for this first page, else the sets the
 * frame is still streaming.
 *
 * - A place's load calls `ensureDrawn` before it draws: in the browser, the
 *   sets its first page is drawn from (`setsDrawnAt`) are then in the copy.
 *   On a move they already are, so it asks nothing. Only when the copy has
 *   none (the visit began on the studio, which brings no sets) is the set
 *   asked for, once, as Watch's load does.
 * - A place's page reads `placeSets`: `now` for a set its first page is
 *   drawn from, `later` for one it streams (a promise, as the place's old
 *   server load streamed it; already settled on a move, so the page draws it
 *   with no wait). Read inside `$derived`, so a refresh of the copy redraws
 *   the place in place.
 */
import { browser } from '$app/environment';
import { orgCopy } from './org-copy.svelte';
import { setsDrawnAt } from './places';
import type { OrgSetName, OrgSets, SomeSets } from './sets';

type Sets = Partial<Pick<OrgSets, 'catalogue' | 'standing' | 'activity'>>;

/** What the frame hands a place: the awaited sets, and the streamed ones. */
export interface FrameSets {
  sets: SomeSets | null;
  setsLater: Promise<SomeSets | null> | null;
}

/**
 * Before a place draws in the browser: the sets its first page draws are in
 * the copy. The frame's are taken first, so this asks for a set only when
 * neither the copy nor the frame holds it.
 */
export async function ensureDrawn(
  org: { id: string; slug: string },
  routeId: string | null,
  frame: FrameSets
): Promise<void> {
  if (!browser) return;
  if (frame.sets) orgCopy.take(frame.sets);
  const missing = setsDrawnAt(routeId).filter(
    (name) => !orgCopy.has(org.id, name)
  );
  if (missing.length === 0) return;
  // A first page that streamed them (it was not this place): wait for that
  // answer, already on its way, rather than asking again.
  const streamed = frame.setsLater ? await frame.setsLater : null;
  if (streamed) orgCopy.take(streamed);
  const still = missing.filter((name) => !orgCopy.has(org.id, name));
  if (still.length > 0) {
    await orgCopy.refresh({ id: org.id, slug: org.slug }, still);
  }
}

export interface PlaceSets {
  /** A set the place's first page is drawn from: the copy's, else the frame's. */
  now<K extends OrgSetName>(name: K): Sets[K];
  /** A set the place streams: settled at once when held, else when it lands. */
  later<K extends OrgSetName>(name: K): Promise<Sets[K]>;
}

/** The sets a place reads, for this org. Reactive in the browser (the copy is). */
export function placeSets(
  org: { id: string; slug: string },
  frame: FrameSets
): PlaceSets {
  const held = browser ? orgCopy.sets(org.id) : null;
  const now = <K extends OrgSetName>(name: K): Sets[K] =>
    (held?.[name] as Sets[K]) ?? (frame.sets?.[name] as Sets[K]);
  return {
    now,
    later(name) {
      const value = now(name);
      if (value !== undefined) return Promise.resolve(value);
      if (frame.setsLater) {
        return frame.setsLater.then(
          (sets) => sets?.[name] as Sets[typeof name],
          () => undefined
        );
      }
      // Nothing holds it and nothing is on its way: ask once.
      if (!browser) return Promise.resolve(undefined);
      return orgCopy
        .refresh({ id: org.id, slug: org.slug }, [name])
        .then(() => orgCopy.sets(org.id)?.[name] as Sets[typeof name]);
    },
  };
}
