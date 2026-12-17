/**
 * The local-first places (Org Home parts 10.9 and 10.10, Codex-4mxee.10.10):
 * the routes drawn from the org's sets, by their route id, each with the
 * sets its first page is drawn from.
 *
 * Each has NO server load, so a move to it asks the server nothing, and
 * its first page is drawn by the server from the sets the frame brings.
 * The frame WAITS only for the sets the place's first page draws (what the
 * place's own server load used to await); every other set it streams, so
 * the browser still keeps all three for the next move and the first answer
 * never waits on a read the place does not draw from (the cost 10.9 left:
 * For you's first answer went 0.56 -> 1.08 s while it paid for the sets AND
 * its own load). A place that is not listed waits for none of them.
 *
 * The places census (`(space)/__tests__/local-first-places.test.ts`) fails a
 * route listed here that keeps a server load.
 */
import type { OrgSetName } from './sets';

/** Every set the frame brings someone inside, awaited or streamed. */
export const ALL_SETS: readonly OrgSetName[] = [
  'catalogue',
  'standing',
  'activity',
];

interface Place {
  /** The sets its first page is drawn from. */
  draws: readonly OrgSetName[];
  /** For anyone signed in, inside or not (Your library): its sets are read for them too. */
  signedIn?: boolean;
}

const PLACES: Record<string, Place> = {
  // Watch, Listen and Read: one kind, worded by your standing (part 10.9).
  '/_org/[slug]/(space)/[kind=kind]': { draws: ['catalogue', 'standing'] },
  // Browse only picks a kind: it is a redirect.
  '/_org/[slug]/(space)/browse': { draws: ['catalogue'] },
  // Portals (part 10.10): the org's portals; yours and your standing stream.
  '/_org/[slug]/(space)/portals': { draws: ['catalogue'] },
  // You (part 10.10): your standing counted against the catalogue.
  '/_org/[slug]/(space)/you': { draws: ['catalogue', 'standing'] },
  // New since (part 10.10): the catalogue after your visit, worded by your standing.
  '/_org/[slug]/(space)/new': { draws: ['catalogue', 'standing', 'activity'] },
  // A topic (part 10.10): its pieces, portals and people; what you have under way in it.
  '/_org/[slug]/(space)/topics/[topicSlug]': {
    draws: ['catalogue', 'standing', 'activity'],
  },
  // Your library (part 10.10): your portals and the topics' names.
  '/_org/[slug]/(space)/library': {
    draws: ['catalogue', 'activity'],
    signedIn: true,
  },
};

/** The local-first places' route ids. */
export const LOCAL_FIRST_ROUTES: readonly string[] = Object.keys(PLACES);

/** The sets the place at this route draws its first page from: none for a place not listed. */
export function setsDrawnAt(
  routeId: string | null | undefined
): readonly OrgSetName[] {
  return (routeId && PLACES[routeId]?.draws) || [];
}

/** Whether the place at this route is for anyone signed in, not only someone inside. */
export function drawnForAnyoneSignedIn(
  routeId: string | null | undefined
): boolean {
  return !!routeId && PLACES[routeId]?.signedIn === true;
}
