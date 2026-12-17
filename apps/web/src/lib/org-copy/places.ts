/**
 * The local-first places (Org Home parts 10.9 and 10.10, Codex-4mxee.10.10):
 * the routes drawn from the org's sets, by their route id, each with the
 * PARTS of the sets its first page is drawn from (`SET_PARTS` in `./sets`).
 *
 * Each has NO server load, so a move to it asks the server nothing, and
 * its first page is drawn by the server from the parts the frame brings;
 * For you alone keeps one (`serverLoad`), which asks the workers nothing.
 * The frame WAITS only for the parts the place's first page draws; every
 * other part it streams, so the browser still keeps all three sets for the
 * next move and the first answer never waits on a read the place does not
 * draw from. Parts, not whole sets (the lead's step 2, 2026-12-17): waiting
 * for whole sets cost Your library 62% on its first answer (every kind and
 * every portal's path, for a page that draws the topics' names and your
 * portals) and Watch 10% (the portals, the people and the plans). A place
 * that is not listed waits for none of them.
 *
 * A part listed here is exactly one the place's view reads `now`
 * (`./views/*`, `kindViewOf`, `browsePath`); one it reads `later` streams.
 * The places census (`(space)/__tests__/local-first-places.test.ts`) fails a
 * route listed here that keeps a server load.
 */
import type { SetPart } from './parts';

interface Place {
  /** The parts its first page is drawn from. */
  draws: readonly SetPart[];
  /** For anyone signed in, inside or not (Your library): its parts are read for them too. */
  signedIn?: boolean;
  /**
   * It keeps a server load, so a move still asks for its data: For you, whose
   * address is also the Front's, and the Front's kept copy needs that load
   * (the lead, 2026-12-17, option 1). For someone inside it reads nothing.
   */
  serverLoad?: true;
  /**
   * Its parts are read only once the frame knows you are inside: the same
   * address draws the Front for anyone else (For you), and their page must
   * never start a read it does not draw. Its first answer waits on the gate,
   * then the parts, as its own load's reads once followed the gate.
   */
  onceInside?: true;
}

const PLACES: Record<string, Place> = {
  // For you (part 10.10): its newest and its picks now (the kinds, with
  // Start here's pick, and the portals); the topics' row, the welcome's
  // plans and your own half stream, as its load streamed them. Someone
  // inside only: a visitor's Front reads none of the sets.
  '/_org/[slug]/(space)': {
    draws: ['kinds', 'portals'],
    serverLoad: true,
    onceInside: true,
  },
  // Watch, Listen and Read: one kind and the topics' sections, worded by
  // your standing (part 10.9).
  '/_org/[slug]/(space)/[kind=kind]': {
    draws: ['kinds', 'topics', 'standing'],
  },
  // Browse only picks a kind (the first with pieces): it is a redirect.
  '/_org/[slug]/(space)/browse': { draws: ['kinds'] },
  // Portals (part 10.10): the org's portals; yours and your standing stream.
  '/_org/[slug]/(space)/portals': { draws: ['portals'] },
  // You (part 10.10): your standing counted against the pieces and the
  // portals, the plans that price the offer, and the install row's icon.
  '/_org/[slug]/(space)/you': {
    draws: ['kinds', 'portals', 'plans', 'appIcon', 'standing'],
  },
  // New since (part 10.10): the pieces after your visit, worded by your standing.
  '/_org/[slug]/(space)/new': { draws: ['kinds', 'standing', 'since'] },
  // A topic (part 10.10): its pieces and people. Its portals STREAM (the
  // owner, 2026-12-17: its frame data stays at 24 kB): their counts draw Go
  // deeper's box and its facts, and the rows land after. So do your own
  // rows (the owner, 2026-12-17: "Stream it too", the cap holds for a member
  // too): the ids of what is under way here draw the top's Carry on box,
  // and the portals you are in land with the portals they mark.
  '/_org/[slug]/(space)/topics/[topicSlug]': {
    draws: [
      'kinds',
      'topics',
      'portalCounts',
      'people',
      'standing',
      'underWayIds',
    ],
  },
  // Your library (part 10.10): your portals and the topics' names.
  '/_org/[slug]/(space)/library': {
    draws: ['topics', 'courses'],
    signedIn: true,
  },
};

/** The places with no server load: a move to one asks the server nothing. */
export const LOCAL_FIRST_ROUTES: readonly string[] = Object.keys(PLACES).filter(
  (route) => !PLACES[route]?.serverLoad
);

/** The parts the place at this route draws its first page from: none for a place not listed. */
export function partsDrawnAt(
  routeId: string | null | undefined
): readonly SetPart[] {
  return (routeId && PLACES[routeId]?.draws) || [];
}

/** Whether the place at this route is for anyone signed in, not only someone inside. */
export function drawnForAnyoneSignedIn(
  routeId: string | null | undefined
): boolean {
  return !!routeId && PLACES[routeId]?.signedIn === true;
}

/** Its parts are read only once you are known to be inside (For you's address is the Front's too). */
export function drawnOnceInside(routeId: string | null | undefined): boolean {
  return !!routeId && PLACES[routeId]?.onceInside === true;
}
