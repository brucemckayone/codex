/**
 * The local-first places (Org Home parts 10.9 and 10.10, Codex-4mxee.10.10):
 * the routes drawn from the org's sets, by their route id.
 *
 * Each has NO server load, so a move to it asks the server nothing, and
 * its first page is drawn by the server from the sets the frame brings.
 * That is the frame's one reason to WAIT for the sets: on every other
 * place it streams them, so the first answer never waits on a read the
 * place does not draw from (the cost 10.9 left: For you's first answer
 * went 0.56 -> 1.08 s while it paid for the sets AND its own load).
 *
 * A place moves here when it moves to the browser's copy; the places
 * census (`(space)/__tests__/local-first-places.test.ts`) fails a route
 * listed here that keeps a server load.
 */
export const LOCAL_FIRST_ROUTES: readonly string[] = [
  '/_org/[slug]/(space)/[kind=kind]',
  '/_org/[slug]/(space)/browse',
];

/** Whether the place at this route draws from the sets (its first page waits for them). */
export function drawsFromSets(routeId: string | null | undefined): boolean {
  return !!routeId && LOCAL_FIRST_ROUTES.includes(routeId);
}
