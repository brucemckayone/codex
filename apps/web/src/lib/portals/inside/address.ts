/**
 * The inside of a portal's address (Codex-4mxee.11.1). It lives at the
 * portal's own member address, `/journeys/<course>/dashboard`, so every way
 * in that already links there (the sidebar's Your portals, Your portal's
 * head, the library, a topic, the sales page's hand-off, checkout) opens it.
 *
 * - no `at`: it opens where you are (`model.ts` landOf);
 * - `at=home`: its home;
 * - `at=<practice slug>`: that practice.
 *
 * The old in-course practice address (`/practice/<slug>`) leads here too.
 * A move inside it rewrites `at` in place (one step in history: Back leaves).
 */
export const AT_HOME = 'home';

/** A practice's key in the address: its slug, or its id when it has none. */
export const practiceKey = (x: {
  slug: string | null;
  contentId: string;
}): string => x.slug ?? x.contentId;

export function insideHref(courseSlug: string, at?: string | null): string {
  const base = `/journeys/${courseSlug}/dashboard`;
  return at ? `${base}?at=${encodeURIComponent(at)}` : base;
}
