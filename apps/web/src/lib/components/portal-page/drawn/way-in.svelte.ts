/**
 * Which way to pay is chosen on a drawn page: the first one, until somebody
 * picks another, and the first again if theirs is no longer offered.
 *
 * The radios take it as `bind:group={choice.id}`, never as `checked`. The page
 * is read and pressed before its scripts are there, and a page loaded again
 * comes with what was pressed put back by the browser. `checked` writes the
 * first way over that as the page is taken over; the binding sees that what
 * stands there is not what the server sent, and keeps it. It looks for the
 * pressed one among the radios of its own component, so they all belong in one.
 */
import type { DocWay } from '$lib/portals/sales/document';

/** Called while a component is being made. */
export function wayIn(ways: () => readonly DocWay[] | null) {
  let picked = $state<string | null>(null);
  const way = $derived(
    ways()?.find((one) => one.pathId === picked) ?? ways()?.[0]
  );
  return {
    /** Undefined only where nothing is on sale. */
    get way(): DocWay | undefined {
      return way;
    },
    get id(): string | null {
      return way?.pathId ?? null;
    },
    set id(id: string | null) {
      picked = id;
    },
  };
}
